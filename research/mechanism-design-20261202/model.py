"""Synthetic exact-reserve AMM experiments; not an EVM or BRO-AMM implementation."""
from dataclasses import dataclass
import math
import numpy as np

TVL = 1_000_000.0
P0 = 100.0
SIGMA = 0.3459  # reported basket sigma; D fee uses a conservative 0.45 band representative
FEE = 0.001004
RENT_DAY = 100.4
STEPS_DAY = 12
DAYS = 30
HOURS_STEP = 24 / STEPS_DAY  # synthetic 24h sessions; 252-session volatility year, not an exchange calendar
FEE_MIN, FEE_MAX = 0.0001, 0.005


@dataclass(frozen=True)
class Policy:
    name: str
    seated: bool = True
    adaptive: bool = False
    bro: bool = False
    auction: bool = False
    vol_a: float = 0.1
    skew: float = 0.003
    bond: float = 0.02
    allowance: float = 0.0002


POLICIES = (
    Policy("current_unseated", seated=False),
    Policy("current_seated"),
    Policy("causal_vol_inventory", adaptive=True),
    Policy("causal_vol_only", adaptive=True, skew=0.0),
    Policy("inventory_only", adaptive=True, vol_a=0.0),
    Policy("bro_inspired", bro=True),
    Policy("ideal_arb_auction", auction=True),
)


@dataclass
class Pool:
    x: float = TVL / (2 * P0)
    y: float = TVL / 2

    def quote(self, side, amount, fee, seated):
        """Exact input: side +1 buys base for quote, -1 sells base for quote."""
        effective = amount if seated else amount * (1 - fee)
        out = self.x * effective / (self.y + effective) if side == 1 else self.y * effective / (self.x + effective)
        return out * (1 - fee) if seated else out

    def swap(self, side, amount, fee, seated):
        out = self.quote(side, amount, fee, seated)
        gross = out / (1 - fee) if seated else out
        fee_base = gross * fee if seated and side == 1 else 0.0
        fee_cash = gross * fee if seated and side == -1 else 0.0
        if side == 1:
            self.x -= gross
            self.y += amount
        else:
            self.x += amount
            self.y -= gross
        return out, fee_base, fee_cash

    def arb_input(self, side, price, fee, seated):
        k = self.x * self.y
        if side == 1:
            raw = math.sqrt(price * (1 - fee) * k) - self.y
        else:
            raw = math.sqrt((1 - fee) * k / price) - self.x
        return max(0.0, raw if seated else raw / (1 - fee))


def charge_integral(pool, side, amount, benchmark, fee, allowance):
    """Fixed-fee BRO-inspired Eq4 special case lambda*a=0, epsilon=0.

    Integrate along marginal CP prices in quote units. For a sell, quote notional
    is gross quote output, NOT input base valued at a possibly different price.
    No reputation, nonlinear fee schedule, account credit, or insurance reserve.
    """
    v = amount if side == 1 else pool.y * amount / (pool.x + amount)
    if v <= 0:
        return 0.0, 0.0
    # Edge decreases along both swap directions. Integrate only until the
    # marginal edge reaches the allowance; this analytic antiderivative avoids
    # quadrature error at the kink and is additive across split trades.
    threshold_reserve = math.sqrt(benchmark * pool.x * pool.y) * math.exp(-side * (fee + allowance) / 2)
    stop = min(v, max(0.0, side * (threshold_reserve - pool.y)))
    if stop == 0:
        return 0.0, v
    ratio = side * stop / pool.y
    initial_edge = side * math.log(benchmark * pool.x / pool.y) - fee - allowance
    charge = max(0.0, initial_edge * stop - 2 * pool.y * ((1 + ratio) * math.log1p(ratio) - ratio))
    return charge, v


def policy_fee(policy, pool, side, observed, ewma_var, age_steps):
    if not policy.adaptive:
        return FEE
    # Variance and age use synthetic-session units. The grade fee is the base;
    # directional discounts can fall below it, within explicit experimental bounds.
    uncertainty = math.sqrt(max(ewma_var, 0) * (age_steps + 1) / STEPS_DAY)
    inv = pool.x * observed / (pool.x * observed + pool.y) - 0.5
    return float(np.clip(FEE + policy.vol_a * uncertainty - side * policy.skew * inv, FEE_MIN, FEE_MAX))


def make_path(seed, scenario="normal", days=DAYS):
    rng = np.random.default_rng(seed)
    n = days * STEPS_DAY
    z = rng.standard_normal(n)
    # Mild volatility regimes; hidden future states are never given to policy.
    sigmas = SIGMA * np.where((np.arange(n) // (5 * STEPS_DAY)) % 2 == 0, 0.75, 1.3)
    returns = -sigmas**2 / (2 * 252 * STEPS_DAY) + sigmas * z / math.sqrt(252 * STEPS_DAY)
    if scenario in ("jump", "thin_bond", "oracle_bias"):
        returns[n // 2] -= 0.20
    prices = P0 * np.exp(np.r_[0.0, np.cumsum(returns)])
    # One potential retail order per step; expected daily volume=$100k.
    notionals = rng.lognormal(-0.5 * 0.5**2, 0.5, n) * 100_000 / STEPS_DAY
    if scenario == "low_volume":
        notionals *= 0.25
    sides = rng.choice([-1, 1], n)
    tolerance = rng.exponential(0.012, n)  # heterogeneous venue preference, not price alpha
    if scenario == "elastic_flow":
        tolerance *= 0.1
    arb_draw = rng.random(n)
    settle_noise = rng.standard_normal(n)
    observed = prices[1:].copy()
    age = np.zeros(n, dtype=int)
    frozen = np.zeros(n, dtype=bool)
    if scenario in ("stale_oracle", "market_closure"):
        start, stop = n // 3, n // 3 + 3 * STEPS_DAY
        observed[start:stop] = prices[start]
        age[start:stop] = np.arange(1, stop - start + 1)
        # Current contract's 25h weekday / 73h weekend grace, in 2h grids.
        frozen[start:stop] = age[start:stop] > (36 if scenario == "market_closure" else 12)
    return dict(prices=prices, notionals=notionals, sides=sides, tolerance=tolerance,
                arb_draw=arb_draw, settle_noise=settle_noise, observed=observed, age=age, frozen=frozen,
                seed=seed, scenario=scenario, days=days)


def simulate(path, policy, rent_day=RENT_DAY):
    pool = Pool()
    fee_x = fee_y = lp_cash = trader_cost = outside_cost = retail_volume = routed_volume = 0.0
    potential_volume = float(np.sum(path["notionals"]))
    arb_profit = arb_gas = total_charge = unsecured = carry = service = bond_volume = 0.0
    fee_at_trade = arb_volume = max_bond = max_residual = 0.0
    equity = [TVL]
    inventory = []
    ewma_var = SIGMA**2 / 252
    previous_obs = P0
    filled = 0
    n = len(path["notionals"])
    arb_probability = 0.25 if path["scenario"] == "low_toxicity" else 1.0
    bond_fraction = 0.00005 if path["scenario"] == "thin_bond" else policy.bond
    # One-hour epochs imply average half-hour lock; stressed keeper waits24h.
    lock_hours = 24 if path["scenario"] == "stale_oracle" else 0.5
    annual_capital_rate = 0.15
    rent_total = rent_day * path["days"] if policy.seated else 0.0
    operating_cost = 3 * path["days"] if policy.seated else 0.0

    for t in range(n):
        price = path["prices"][t + 1]
        observed = path["observed"][t]
        fee_reference = ewma_var  # update AFTER using this step, avoiding return lookahead
        active = not path["frozen"][t]
        # Causal valuation: policy only sees observed, arbitrageur sees current fair.
        if active and path["arb_draw"][t] < arb_probability:
            side = 1 if price > pool.y / pool.x else -1
            fee = policy_fee(policy, pool, side, observed, fee_reference, path["age"][t])
            amount = pool.arb_input(side, price, fee, policy.seated)
            out = pool.quote(side, amount, fee, policy.seated)
            gross_profit = out * price - amount if side == 1 else out - amount * price
            predicted, v = charge_integral(pool, side, amount, price, fee, policy.allowance) if policy.bro else (0, 0)
            predicted = min(predicted, bond_fraction * v)
            capcost = bond_fraction * v * annual_capital_rate * lock_hours / (365 * 24)
            predicted_transfer = 0.8 * gross_profit if policy.auction else 0.0
            arb_service = 0.10 if policy.bro else 0.0
            if gross_profit - predicted - predicted_transfer - capcost - arb_service > 0.50:
                before = pool.x * price + pool.y
                # Decision benchmark is 1.5sec later; Gaussian innovation never used in pre-trade decision.
                benchmark = price * math.exp(SIGMA / math.sqrt(252 * 23400 / 1.5) * path["settle_noise"][t])
                if path["scenario"] == "oracle_bias":
                    benchmark *= 1.02
                c, v = charge_integral(pool, side, amount, benchmark, fee, policy.allowance) if policy.bro else (0, 0)
                collected = min(c, bond_fraction * v)
                out, fx, fy = pool.swap(side, amount, fee, policy.seated)
                fee_x += fx
                fee_y += fy
                fee_at_trade += fx * price + fy
                transfer = 0.8 * gross_profit if policy.auction else 0.0
                lp_cash += collected + transfer
                total_charge += collected
                unsecured += max(c - collected, 0)
                carry += capcost
                bond_volume += bond_fraction * v
                max_bond = max(max_bond, bond_fraction * v)
                service += 0.10 if policy.bro else 0.0
                arb_profit += gross_profit - collected - transfer - capcost - arb_service - 0.5
                arb_gas += 0.5
                arb_volume += amount if side == 1 else amount * price
                # Trade and charge transfer conserve marked wealth (excluding explicit external costs).
                residual = ((pool.x * price + pool.y - before) + collected + transfer
                            + fx * price + fy
                            + gross_profit - collected - transfer - capcost - arb_service - 0.5
                            + capcost + arb_service + 0.5)
                max_residual = max(max_residual, abs(residual))

        side = int(path["sides"][t])
        notional = path["notionals"][t]
        amount = notional if side == 1 else notional / price
        fee = policy_fee(policy, pool, side, observed, fee_reference, path["age"][t])
        out = pool.quote(side, amount, fee, policy.seated)
        cost = notional - out * price if side == 1 else notional - out
        outside = notional * (0.0004 + notional / 100_000_000)  # fee + linear impact
        # Retail anticipates potential future benchmark noise and expected clawback.
        predicted, v = charge_integral(pool, side, amount, price, fee, policy.allowance) if policy.bro else (0, 0)
        capcost = bond_fraction * v * annual_capital_rate * lock_hours / (365 * 24)
        expected = min(predicted, bond_fraction * v) + capcost + (0.10 if policy.bro else 0.0)
        if active and cost + expected <= outside + path["tolerance"][t] * notional:
            before = pool.x * price + pool.y
            benchmark = price * math.exp(SIGMA / math.sqrt(252 * 23400 / 1.5) * path["settle_noise"][t])
            if path["scenario"] == "oracle_bias":
                benchmark *= 1.02
            c, v = charge_integral(pool, side, amount, benchmark, fee, policy.allowance) if policy.bro else (0, 0)
            collected = min(c, bond_fraction * v)
            out, fx, fy = pool.swap(side, amount, fee, policy.seated)
            fee_x += fx
            fee_y += fy
            fee_at_trade += fx * price + fy
            lp_cash += collected
            total_charge += collected
            unsecured += max(c - collected, 0)
            carry += capcost
            bond_volume += bond_fraction * v
            max_bond = max(max_bond, bond_fraction * v)
            service += 0.10 if policy.bro else 0
            trader_cost += cost + collected + capcost + (0.10 if policy.bro else 0)
            retail_volume += notional
            filled += 1
            residual = ((pool.x * price + pool.y - before) + collected + fx * price + fy
                        - cost - collected - capcost - (0.10 if policy.bro else 0.0)
                        + capcost + (0.10 if policy.bro else 0.0))
            max_residual = max(max_residual, abs(residual))
        else:
            outside_cost += outside
            routed_volume += notional
        # Rent is accrued as separate claimable cash, not reinvested pool reserves.
        wealth = pool.x * price + pool.y + lp_cash + rent_total * (t + 1) / n
        equity.append(wealth)
        inventory.append(pool.x * price / (pool.x * price + pool.y))
        daily_scaled_return = math.log(observed / previous_obs) ** 2 * STEPS_DAY
        ewma_var = 0.98 * ewma_var + 0.02 * daily_scaled_return
        previous_obs = observed

    terminal = path["prices"][-1]
    lp = equity[-1]
    hodl = TVL / 2 + TVL / (2 * P0) * terminal
    bidder = fee_x * terminal + fee_y - rent_total - operating_cost
    eq = np.asarray(equity)
    drawdown = float(np.max(1 - eq / np.maximum.accumulate(eq)))
    return dict(policy=policy.name, seed=path["seed"], scenario=path["scenario"],
                lp_return=(lp - TVL) / TVL, lp_excess_hodl=(lp - hodl) / TVL,
                lp_drawdown=drawdown, bidder_pnl=bidder,
                aggregate_lp_bidder_excess=(lp + bidder - hodl) / TVL,
                fees_usd=fee_at_trade, rent_usd=rent_total, operating_cost=operating_cost,
                fee_claim_terminal_usd=fee_x * terminal + fee_y,
                retail_cost_bps=trader_cost / retail_volume * 1e4 if retail_volume else 0,
                all_demand_cost_bps=(trader_cost + outside_cost) / potential_volume * 1e4,
                fill_rate=filled / n, volume_fill_rate=retail_volume / potential_volume,
                outside_volume=routed_volume, retail_volume=retail_volume, arb_volume=arb_volume,
                arb_net_profit=arb_profit, arb_gas=arb_gas,
                reconciliation_usd=total_charge, unsecured_charge_usd=unsecured,
                bond_carry_usd=carry, settlement_cost_usd=service,
                max_trade_bond_usd=max_bond, bond_notional_sum=bond_volume,
                inventory_deviation=float(np.mean(np.abs(np.array(inventory) - .5))),
                max_accounting_residual=max_residual)


def tail_loss(values, alpha=0.95):
    """Empirical ES/CVaR of signed losses; negative means all tail paths gained."""
    a = np.sort(-np.asarray(values))
    count = max(1, math.ceil(len(a) * (1 - alpha) - 1e-12))
    return float(np.mean(a[-count:])), count


def summarize(rows):
    groups = {}
    for row in rows:
        groups.setdefault((row["scenario"], row["policy"]), []).append(row)
    output = []
    numeric = [k for k in rows[0] if k not in ("policy", "seed", "scenario")]
    for (scenario, policy), group in groups.items():
        record = dict(scenario=scenario, policy=policy, paths=len(group))
        for key in numeric:
            record[key] = float(np.mean([r[key] for r in group]))
        record["lp_cvar95_loss"], record["cvar_tail_count"] = tail_loss([r["lp_return"] for r in group])
        record["excess_cvar95_loss"], _ = tail_loss([r["lp_excess_hodl"] for r in group])
        record["bidder_loss_probability"] = float(np.mean([r["bidder_pnl"] < 0 for r in group]))
        output.append(record)
    return output

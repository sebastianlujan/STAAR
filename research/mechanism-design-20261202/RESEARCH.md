# STARR Mechanism Research

**Research date:** 2026-12-02. **Status:** reproducible synthetic research, not a market backtest or safety certification. **Updated recommendation:** keep Markowitz-style risk-aware baskets plus Minkowski trade-set routing (M+K) as the foundation. Adding collateral-backed surplus recovery directly compensates LPs and improves the modeled rent envelope in comparable-depth markets, but slows price correction and remains vulnerable to benchmark error and strategic trade splitting. Section 10 tests this combination with finite funded accounts; it is a research candidate, not a deployment recommendation. A deep cheap outside venue still defeats the commercial case. The AS-inspired fee control adds no material LP benefit here. Markowitz supplies allocation risk control; Minkowski supplies routing geometry, not a new investment frontier or yield source.

## 1. What is useful for each role?

| Role | Valuable outcome | What would be misleading |
|---|---|---|
| LP | Net economic return after adverse selection and costs, acceptable absolute drawdown, and executable exits | Showing fees or rent while ignoring the losses and the payer's ability to keep paying |
| Trader | Competitive final execution, reliable availability, bounded charges, transparent settlement | Improving LP results by silently charging traders later or rejecting most useful demand |
| Fee-seat bidder | Fee income and any separately earned strategy P&L exceed rent, funding, and operations | Assuming unlimited bidders will subsidize a fixed rent |
| Basket holder / curator | Understandable asset exposures, concentration limits, tested risk budgets and explicit migration | Treating a risk grade as insurance or confusing basket risk with LP risk |

The existing roles matter. In `contracts/src/contracts/StarrHook.sol:133–150,193`, seated swap fees go to the bidder while the native LP fee is zero. LPs receive auction rent; the seat does not currently grant discretion over the fee table or exclusive arbitrage rights. `StarrSeatAuction.sol:123–139,169–195` implements prepaid term rent and time-window distribution. Current basket weights are immutable; [ADR 0011](../../docs/adr/0011-rebalancing-by-versions.md) describes migration through versions. A new curator strategy must specify real powers and limits instead of attaching an active-management label to fee ownership.

The audit began at `51457477bc6f5f5c73551053e1a0b881aafdfca1`; `results/metadata.json` records the run's HEAD. For the original run, a concurrent documentation-only commit advanced HEAD without changing its contracts. The later combined experiment uses the same pre-keeper gross-rent accounting; Section 9 records the subsequent keeper change and its cost adjustment. The finite-collateral experiment in Section 10 includes keeper costs directly and pins its own source hashes and run snapshot. The current deployment uses a factory-created basket initialized at NAV; the earlier FixedBasket demonstration gap is obsolete.

## 2. Atrium requests: what was actually verified

The supplied [Notion page](https://atriumacademy.notion.site/atrium-academy-request-for-hooks) could not be read through the web extractor, and a browser connection was unavailable. Its child entries were not verified. A separate organizer-authored [Request for Hooks article](https://blog.atrium.academy/uniswap-hook-incubator-2025-wrapped) was readable.

| Organizer's published direction, paraphrased | STARR application | Evidence in this package |
|---|---|---|
| Curators govern strategy parameters and access | Explicit risk and fee envelopes; manager accountability | Architecture proposal; no curator implementation |
| Depositors follow liquidity managers | Compare net LP outcomes against a benchmark | Simulation metrics; no reputation or manager marketplace |
| Rebalance using oracle or external signals | Initial risk-aware baskets, inventory-sensitive fees | Allocation and fee experiments; no live rebalancing |
| Performance fees, backtesting, strategy migration | Funded LP hurdle and versioned strategy comparisons | Backtesting infrastructure created; hurdle untested |
| Give more responsibility to stronger managers | Allocate capital using sustained, risk-adjusted results | Proposed, not simulated |

The article's earlier cohorts also discuss flow-quality rebates and returning extracted value to LPs. Those motivate the BRO and auction comparators. This is a mapping to the verified article, not a claim to have recovered the Notion board.

## 3. Lessons from more sophisticated mechanisms

| Mechanism | Useful idea | What must change in STARR / key limit |
|---|---|---|
| [am-AMM](https://arxiv.org/html/2403.03367v4) | A manager pays LPs for fee-setting and collection rights; internalizing fees can change its own arbitrage incentives | STARR's fee table is externally bounded/fixed by grade. Fee rights alone do not capture all outside arbitrage; equilibrium results need competition and participation assumptions |
| [Angstrom](https://github.com/SorellaLabs/angstrom/blob/main/contracts/docs/overview.md) | Auction top-of-block value for LPs and batch subsequent orders | Requires execution access, ordering, bundle construction and node infrastructure. An ordinary fee seat does not confer those rights |
| [FM-AMM](https://arxiv.org/pdf/2307.02074.pdf) | Uniform batch execution at the resulting marginal price, with competitive arbitrage aligning prices in its model | Different execution semantics. Perfect external prices and costless batch clearing cannot be assumed into a deployable hook |
| [Historical CoW AMM](https://github.com/cowprotocol/cow-amm/blob/main/docs/amm.md) | Solvers compete over batch settlement and reserve-product constraints | A settlement architecture, not a fee auction. This repository is archived; it is not evidence of its exact current production design |
| [DODO PMM](https://docs.dodoex.io/en/product/pmm-algorithm/the-mathematical-principle-of-pmm) | Scarcity-sensitive prices around an oracle guide price | Changes the pricing curve and reserve targets. Oracle errors and inventory losses remain |
| [Optimal dynamic-fee research](https://arxiv.org/html/2506.02869v2) | Inventory and price deviations influence directional fees under fee-sensitive flow | Its modeled objective and execution assumptions differ from LP total wealth; negative-fee solutions may need funded rebates |
| [BRO-AMM](https://github.com/peersky/ammbro/blob/main/paper.rendered.md) | Bonded settlement can recover extraction while preserving an allowance for useful corrections | Adds signed benchmarks, collateral, settlement liveness, reputation accounting and potentially large future trader liabilities |

We studied these mechanisms, but simulated only explicitly named reduced models. The ideal auction comparator is an assumed 80% transfer of arbitrage surplus after retaining enough to cover modeled costs. It is **not** an Angstrom, FM-AMM or CoW implementation. DODO's curve, manager reputation, performance fees, routing infrastructure and live rebalance execution were not simulated.

## 4. BRO-AMM: promising transfer mechanism, conditional guarantees

BRO means **Bonded Reconciliation Oracle AMM**, by Tims Pecerskis (`peersky`). [The author's introduction](https://ethresear.ch/t/bro-amm-a-bonded-reconciliation-oracle-amm-as-a-low-risk-defi-primitive/26138) and repository describe research, historical replay, simulation and contracts; we did not verify a production deployment or reproduce the author's empirical results.

A swap executes immediately, while its economic charge settles later. The paper's reference score values pool inflows against a signed directional bid/ask benchmark at a defined decision instant. For correcting flow, marginal edge is

\[
e(u)=\max\{\eta\log(\hat P/p(u))-f-\epsilon,0\},\qquad
C=\int_0^v[e(u)-(1-\lambda a)\min(e(u),m)]\,du.
\]

Here prices are quote/base, notional and charges are quote currency, and edge, fee, allowance and tolerance are dimensionless fractions. Each marginal unit retains at most its allowed edge. Using an average-edge cap instead can reward overshooting the benchmark; the paper explicitly rejects it.

The full mechanism also has stake-dependent fees, an allowance controller, parked collateral, a funded transferable reputation token, surplus rebates and a reserve. Its hourly settlement epochs are distinct from the seconds-long benchmark latency. Appendix E bounds income by

\[
\Lambda_t\ge\theta^*\sum_i V_i-U_t-Z_t,
\]

where unrecovered shortfalls and unsecured unpaid charges remain. This is not an unconditional guarantee of positive inventory P&L. Contract bugs, sandwiches and a compromised oracle are outside important parts of the paper's threat model.

**Our experiment** uses the fixed-fee, no-reputation, no-lateness-penalty case of the marginal integral, integrated analytically along a constant-product curve. Actual collection is capped by a per-trade bond; every collected dollar is charged to the counterparty and credited to LPs. Carry uses 15% annual funding and an assumed average half-hour lock, stressed to 24 hours. Settlement has a $0.10 modeled charge. There is no reserve covering uncollected amounts.

Important omissions: arbitrageurs start from the ordinary CP optimal quantity and decide whether its post-charge profit covers costs; this is not a solved BRO strategy equilibrium. Bonds are replenishable per trade, not a finite shared account budget. Overlapping parked obligations, endogenous bond supply, REP scarcity and endogenous settlement failure are absent. `max_trade_bond_usd` is not total required collateral. The full BRO paper's high fee for fresh/undercovered accounts is also omitted. These omissions limit both optimistic and pessimistic comparisons.

**The most important stock-basket issue is the benchmark.** Underlying stock NAV is not automatically an executable bid/ask for the token basket. Robinhood's [stock-token documentation](https://docs.robinhood.com/chain/stock-tokens/) distinguishes authorized primary-market access and tokenization windows from secondary onchain trading. A legitimate basis discount, access restriction or closed primary market could otherwise be scored as extraction. STARR's risk oracle is not by itself the signed, latency-calibrated, executable-price infrastructure BRO requires.

## 5. What the simulations actually found

The main experiment uses $1m initial liquidity, 30 synthetic sessions, 200 untouched test paths and common prices, potential orders and preference draws. Eight policies are evaluated; eight stresses use 60 paths each. Training uses seeds 100–119 and validation 500–519; test seeds start at 10000. Parameters are frozen before test results. See [metadata](results/metadata.json), [full paths](results/paths.csv), [paired differences](results/paired_differences.csv) and the [trade-off chart](figures/mechanism_tradeoffs.png).

These are **full-range constant-product simulations**, not an EVM replay of concentrated positions. The unseated comparator retains input fees in reserves, as in a v2-style compounding pool; real v4 fees accrue as LP claims and do not automatically increase active liquidity. Its label describes fee ownership, not bit-for-bit v4 behavior. The reference basket sigma is 34.59% from `sim/out/params.json`; the D fee uses its 45% band representative. Raw historical rounds are absent, so no historical return claims are made. Covariances, orders and outside execution are assumed.

The base order is about $8,333 against $1m TVL. Outside cost is 4bps plus modeled impact. Traders have exponential venue preference with mean **120bps**, reduced to 12bps in the elastic-flow stress. This is an assumption, not evidence that users accept such pricing. Filled orders average approximately 157bps of execution cost in the seated baseline, far above its 10.04bps fee: modeled depth and order size dominate. The assumed outside venue for the identical basket may in reality require trading and assembling underlying tokens. Measure actual quotes, route feasibility and mint/redeem costs before optimizing fees. A path shares potential demand across policies but executed volume changes with all-in price. Rerouted orders remain in the all-demand cost metric.

### Normal scenario: out-of-sample results

LP excess is terminal wealth minus matched HODL, divided by initial capital. It is **not formal LVR**. Tail loss is the mean of the worst 10 absolute-return paths. Bidder P&L includes fee claims marked at the terminal price, rent and $3/session assumed operating costs.

| Policy | LP excess vs HODL | LP 95% tail loss | All-demand cost, bps | Pool fill rate | Bidder P&L / 30 sessions |
|---|---:|---:|---:|---:|---:|
| Unseated | -0.0575% | 10.53% | 39.56 | 29.86% | $0 |
| Seated | +0.0861% | 10.37% | 39.54 | 29.82% | $-1,515 |
| BRO-inspired | +0.9881% | 9.49% | 34.70 | 33.67% | $-1,793 |
| Ideal auction | +0.9723% | 9.48% | 39.32 | 30.10% | $-1,548 |
| Dynamic fee | +0.0861% | 10.37% | 39.06 | 28.47% | $-714 |

The dynamic policy changed LP wealth by approximately **−$0.34 per $1m**, with paired 95% normal-approximation interval **[−$0.89, +$0.20]**. Its bidder improvement was about **$801**, but the bidder still lost money. Pool fill fell by 1.35 percentage points. The modest reduction in all-demand cost also includes more rerouting; it is not evidence that every filled trader received a better quote.

There is a structural explanation. With seated fees removed from a full-range CP pool, the reserve product stays approximately constant. After arbitrage aligns its terminal price, LP inventory value is near \(2\sqrt{kP_T}\), plus rent and other LP-directed transfers. Changing bidder-owned fees does not automatically compound LP reserves. This is known invariant geometry, not a newly discovered theorem; concentrated liquidity and endogenous rent would need separate analysis.

BRO-inspired charges and the ideal auction improve LP results **by transferring modeled arbitrage surplus**, not by creating wealth. Their fee-only bidders remain loss-making at the assumed rent. Hence these results do not demonstrate a sustainable improvement for every role. A bidder's own arbitrage could add income, but that strategy and auction competition are not modeled; negative fee-only P&L is not a proof that every manager strategy fails.

A useful redistribution illustration is available without another market model: reduce the BRO-inspired rent from $100.40/day to its simulated mean fee-only break-even of about **$40.63/day**. The same trading paths then give LP excess of approximately **+0.8088%**, while mean bidder P&L becomes zero. This remains above unseated LP excess of −0.0575%. It is an exact internal-transfer calculation, **not a competitive auction equilibrium**: bidder loss probability, required return on capital, risk premia, endogenous participation and adverse scenarios still need evaluation. Lowering rent would reduce the LP's fixed compensation and raise its absolute tail loss. See `results/rent_redistribution.csv`.

### Stresses and negative results

- **Demand elasticity:** with mean preference reduced to 12bps, current seated fills fall to 0.16%; BRO-inspired fills are 4.12%. Bidder losses worsen to roughly $2,728 and $2,879. Competitive routing is a first-order product constraint.
- **Jump:** a −20% log-price shock produces LP tail losses of 18.55% for seated and 17.62% for BRO-inspired. Recapture reduces a component of loss; it does not remove market exposure.
- **Insufficient bond:** on the same jump paths, reducing the bond from 2% to 0.005% of notional leaves only about $46 collected against $15,305 uncollected charges. The apparent protection almost disappears. This stress is our reduced variant, not the full paper's coverage-fee response.
- **Wrong benchmark:** a persistent +2% benchmark bias increases charges and LP receipts, but that is misallocation, not protection. The simulation does not let traders learn the bias; it is a stress on settlement accuracy.
- **Reference outages:** 25-hour and 73-hour grace proxies are included. Outside hedging remains available, so this does not faithfully reproduce a closed underlying exchange or inaccessible redemption.

The 95% tail metric uses only 3 stress paths per policy; it is exploratory. No confidence interval is a bound on real future losses. Portfolio cash is also assumed stable and riskless; USDG depeg, issuer, custody, contract and liquidation risks are absent.

## 6. Markowitz, Minkowski and Avellaneda–Stoikov

**Markowitz** is the mean–variance efficient-frontier framework: minimize \(w^\top\Sigma w\) subject to an expected-return target and portfolio constraints. Reliable expected-return estimates are not available here, so this study optimizes risk at matched exposure without inventing alpha. [Original paper](https://onlinelibrary.wiley.com/doi/abs/10.1111/j.1540-6261.1952.tb01525.x)

**Minkowski sums**, \(A\oplus B=\{a+b:a\in A,b\in B\}\), combine feasible exposure or trade sets. They can represent a pool plus available hedges, with collateral and shared-capital constraints imposed afterward. They do not select an optimum or make a hedge free. [CFMM geometry](https://arxiv.org/abs/2308.08066) and [optimal CFMM routing](https://web.stanford.edu/~boyd/papers/cfmm_routing.html) provide a rigorous foundation for this direction. Fixed execution costs can turn a convex routing problem into a mixed-integer problem; none of this proves the entire STARR simulation convex.

**Avellaneda–Stoikov** motivates an inventory penalty. In its one-lot normalization the approximate reservation price is \(r=s-\gamma q\sigma^2(T-t)\): long inventory lowers the preferred selling price. Its assumptions include Brownian prices and modeled Poisson executions, and it focuses on inventory risk. [Original paper](https://math.nyu.edu/inmemoriam/avellaneda/HighFrequencyTrading.pdf)

Our bounded directional fee is an **AS-inspired heuristic**, not its optimal strategy:

\[
e=\frac{xP_{obs}}{xP_{obs}+y}-\tfrac12,\qquad
f_{buy}=\operatorname{clip}(f_0+a\hat\sigma\sqrt{age+\Delta t}-\kappa e),
\quad f_{sell}=\operatorname{clip}(f_0+a\hat\sigma\sqrt{age+\Delta t}+\kappa e).
\]

In the AS reservation-price formula, sigma is price volatility per square-root time and gamma has inverse-currency units. In our fee heuristic, sigma is return volatility per square-root synthetic session; the inventory deviation, fees and tuning coefficients are dimensionless. Only observations available at the decision are used; variance is updated after the step. Discounting base purchases when the pool is too long encourages inventory reduction. Experimental fees are clipped to 1–50bps, a proposed extension rather than the existing immutable fee table. Dynamic-only and inventory-only ablations are in the result files.

### Separate basket-allocation experiment

Three synthetic assets use the reported QQQ/NVDA/TSLA volatility references and assumed correlations. Fit on 252 observations; test on 200 new 252-session paths. All primary comparisons use **20% cash and 80% risky exposure**, risky-asset weights between 10% and 50%, and a 5% grid. Allocation happens once, followed by buy-and-hold units; initial turnover costs 10bps. No free periodic rebalance is assumed.

Covariance shrinkage uses \(\hat\Sigma=.65S+.35\operatorname{diag}(S)\); see [Ledoit–Wolf](https://ledoit.net/honey.pdf). The separate CVaR candidate minimizes empirical daily tail loss on training data, not annual future loss. The [Rockafellar–Uryasev formulation](https://sites.math.washington.edu/~rtr/papers/rtr179-CVaR1.pdf) is useful for a future constrained allocation engine. It controls modeled scenarios, not unknown risks. For fractional losses, the empirical definition is

\[
\operatorname{CVaR}_{\alpha}(L)=\min_z\left[z+\frac{1}{(1-\alpha)N}\sum_{i=1}^N\max(L_i-z,0)\right],\qquad \alpha=0.95.
\]

Losses and the threshold z use the same units. Our reported path-level tail averages equal this empirical definition when the tail fraction selects an integer number of equally weighted paths.

| Scenario | Initial allocation | Mean realized annual volatility | Annual 95% tail loss |
|---|---|---:|---:|
| normal | Equal weight | 31.69% | 44.48% |
| normal | Shrinkage allocation | 27.90% | 41.55% |
| Correlation stress | Equal weight | 35.41% | 48.87% |
| Correlation stress | Shrinkage allocation | 31.19% | 44.97% |
| Joint crash | Equal weight | 39.67% | 56.34% |
| Joint crash | Shrinkage allocation | 35.28% | 52.49% |

Shrinkage selects risky weights 50% QQQ, 15% NVDA and 35% TSLA, rather than one-third each. It reduces modeled risk, but a 41.55% annual tail loss—and 52.49% in the joint-crash stress—does not support advertising this as a safe moderate-risk product. It is a lower-volatility tilt within a narrow, correlated asset menu. Synthetic mean returns are sampling noise around the declared zero arithmetic drift, not alpha forecasts. [Allocation chart](figures/allocation_risk.png)

Increasing cash also lowers modeled risk, as the separate grid shows, but reduces risky exposure. Such points must not be presented as free improvements over exposure-matched baskets. The finite grid is a measured set of trade-offs, not a globally optimal efficient frontier.

## 7. A feasible economic envelope before further complexity

For a fully arbitraged 50/50 full-range CP pool under continuous diffusion, an indicative daily LVR cost is

\[
\widehat{LVR}_{day}\approx V\sigma^2/(8\cdot252).
\]

This is an algebraic reference, not an extra deduction in the swap simulation. Exact simulated reserve trades already contain arbitrage losses. Formal LVR requires a self-financing rebalancing comparator and differs from impermanent loss. [LVR paper](https://arxiv.org/abs/2208.06046)

At $1m depth and 45% annual sigma, this reference is about $100.45/day, close to the existing $100.40 D rent. At $10m it is about $1,004/day; fixed reference-volume rent does not scale automatically. At 34.59% it is about $59.35/day. Real concentration, liquidity changes, fees, jumps and finite arbitrage change these estimates.

A useful feasibility screen is

\[
R_{min}=\widehat{LVR}+C_{LP}+buffer,\qquad
R_{max}=E[eligible\ fee\ income+manager\ strategy\ P\&L]-C_{manager}-required\ margin.
\]

If \(R_{min}>R_{max}\), no rent in that interval can meet both modeled objectives. The fee-only diagnostics omit manager strategy P&L explicitly. Calibration should use executed eligible volume, actual depth and an uncertainty buffer, not potential arrivals alone. Raising LP rent without participation can leave seats empty; lowering rent to attract bidders moves risk back to LPs.

The current oracle's one-factor variance calculation omits residual cross-correlation (see `StarrRiskOracle.sol`, lines 407–428). For long-only weights and nonnegative pairwise residual-correlation bound \(\bar\rho\), a conservative modeled residual variance is

\[
(1-\bar\rho)\sum_i w_i^2s_i^2+\bar\rho(\sum_iw_is_i)^2,
\]

plus the common-factor variance. Equal positive residual correlations attain this bound. This is a standard covariance bound, not a novelty claim; the input bound still requires empirical justification. The diagnostic CSV shows how a grade can understate risk when “idiosyncratic” tech exposures move together.

## 8. Recommended next product and acceptance test

The best next prototype is a **curator policy with explicit risk limits, economically feasible compensation, and transparent trader execution**. Separate basket construction from market-making risk. Keep new basket versions and strategy migration explicit. Start with measured depth/volume-aware rent and a clear destination for any additional fee or recovered surplus; a fee increase paid only to the seat is not direct LP compensation.

A useful research objective is

\[
\max_{w,f,R,policy}\ E[r_{LP}-r_{HODL}]-\lambda\operatorname{CVaR}_{.95}(-r_{LP})
\]

Here both returns are fractions of initial capital and lambda is dimensionless. The constraints are an absolute LP loss budget, trader all-in cost no worse than a declared baseline tolerance, minimum fill/availability, nonnegative expected manager profit after costs, concentration/collateral limits and conservation of transfers. A multi-objective Pareto set is preferable to concealing role preferences in one score. This is a proposed optimization problem, not one solved globally here.

Priority order:

1. **Validate the feasible rent interval and flow assumptions.** Replay actual reachable liquidity, swaps, router alternatives and bidder costs. Include the unseated fallback and manager-owned arbitrage explicitly.
2. **Improve the risk model and basket menu.** Use robust covariance estimates, stress correlated residuals, and define a numerical risk budget before calling any product moderate risk.
3. **Make LP-directed compensation explicit.** Test fee sharing or a funded performance hurdle, with a benchmark that cannot be gamed by taking more beta or manipulating settlement prices. These are proposals, not tested mechanisms here.
4. **Validate BRO-inspired settlement before production integration.** Section 10 now tests finite accounts, overlapping locks and endogenous correction sizing. Strategic splitting, a defensible token-basket benchmark, fresh-account policy, keeper failure and dispute handling still need resolution.
5. **Treat batch execution as a separate architecture.** Verify sequencing rights and integrate an actual auction or solver system before attributing the optimistic transfer result to a deployable design.

ML is premature without a defensible training dataset and execution feedback. If used later, it should first estimate observable quantities such as volatility, arrival elasticity or settlement uncertainty, beat transparent baselines out of sample, and operate within deterministic limits. It cannot replace collateral, conservation or a viable source of surplus.

**No mathematical breakthrough or all-role Pareto improvement was established at the tested fixed parameters.** The useful result is narrower and actionable: dynamic fees alone barely change seated LP inventory outcomes here; actual surplus recapture can help but needs collateral and execution rights; robust allocation reduces some exposure risk but leaves substantial tails. The next experiment should test the economic and benchmark constraints that this study exposed.

## 9. Follow-up: Markowitz, Avellaneda-Stoikov and Minkowski together

**These are complementary layers, not three interchangeable yield strategies.** Markowitz changes which risks the basket holds; an AS-inspired rule changes how inventory is priced; Minkowski trade-set aggregation tells a router how to combine existing liquidity. We tested all eight on/off combinations in a new experiment rather than adding their separate headline gains together.

The result favors **Markowitz plus actual route optimization as the first combined prototype**. The bounded AS fee control did not add material LP benefit in this architecture and at these parameters. That is a result about this fee-only approximation and already-arbitraged CP pools, not a rejection of the full Avellaneda-Stoikov model.

### A fair eight-arm experiment

The new files are `combined_model.py`, `run_combined.py`, `test_combined.py`, and `results/combined/`. The original model and results remain intact. We ran **5,600 policy/path evaluations**: 200 shared test paths for each normal liquidity regime and 60 paths per stress. Every path lasts 30 synthetic sessions. There are ten tail paths in normal 95% CVaR estimates and three in each stress estimate.

- **M, Markowitz:** fit a shrinkage covariance on 252 training observations only, then choose a long-only minimum-variance allocation on the declared 5% grid. The selected risky weights are 50% QQQ, 15% NVDA and 35% TSLA. Both M-on and M-off retain the same 20% cash and 80% risky exposure. Both start with an already-formed basket; initial construction costs are excluded for both. Units then remain fixed, so no free continuous rebalancing is introduced.
- **A, AS-inspired control:** a bounded directional output-fee skew responds to inventory and lagged return variance. Gamma=100 and a one-session horizon are fixed before test evaluation; the initial variance comes from the training covariance. There is no fitted arrival-intensity model, HJB solution, negative fee or extra volatility surcharge in this experiment.
- **K, Minkowski/routing:** choose the optimal split across two existing finite CP venues, including a fixed $0.50 cost for each venue used and a per-venue input capacity of 10% of its current reserve. K-off has access to exactly the same venues, capital and capacities, but selects the best feasible single venue.

All arms share the same underlying three-asset innovations, potential order sizes and sides, and reservation tolerances. Basket composition changes the basket price, so **each LP is compared with its own basket/USD HODL benchmark**. For initial risky weights w and cash fraction c=0.2,

\[
P_w(t)=P_0\left[c+(1-c)\sum_iw_i\frac{S_i(t)}{S_i(0)}\right].
\]

STARR begins with $1m liquidity. The outside venue has either $1m total liquidity (**comparable**) or $200m (**deep**, with a $100m quote reserve matching the earlier impact denominator). Both venues retain reserve state and charge output fees into separate claims; explicit arbitrage transactions, traders, fee owners and gas sinks are reconciled. This is a new consistent two-venue model, so its levels should not be directly compared with the earlier one-venue/unseated-compounding experiment.

The STARR base fee and gross rent remain fixed across M-on and M-off to isolate the three factors. An actual grade-aware fee/rent recalibration is a separate design question. Traders use the current observable reference for quote limits; costs are subsequently measured at the model's current fair value. Costs are reported alongside fill rates because the sets of executed orders differ. No rejected order is presented as a free execution.

**Accounting snapshot:** the models use gross LP rent from the pre-keeper design at `dcaa5f6`; the complete hash is in `accounting_scope.json`. The repository advanced during this follow-up; the combined run's HEAD is recorded in its metadata. Current keeper code can deduct up to $0.05/hour from rent, or $1.20 per 24-hour session. The tables below preserve the frozen gross-rent experiment. Applying that maximum lowers every arm's 30-session LP return by $36/$1m, or **0.0036 percentage points**. This common adjustment does not change the paired differences, but matters for narrow profit claims and rent feasibility.

### What the mathematics does here

From the AS reservation-price adjustment, write excess inventory as q=eW/P, wealth-scaled risk aversion as gamma=Gamma/W, and price variance as approximately P squared times return variance. The fractional inventory adjustment is

\[
\delta_t=\Gamma e_t\widehat{\sigma}_{ret,t}^{\,2}\tau,
\qquad e_t=\frac{x_tP_{obs,t}}{x_tP_{obs,t}+y_t}-\frac12.
\]

The proposed buy fee is clipped from f0-delta and the sell fee from f0+delta. Gamma, e and fees are dimensionless; return variance is per session and tau is in sessions. The variance estimate updates after the current decision. This preserves the inventory direction of AS while acknowledging that a fee hook does not control two independent limit-order quotes.

For Minkowski aggregation, each venue exposes a feasible set of net token exchanges. Their sum represents attainable aggregate exchanges, before imposing the shared order budget and costs. With a fixed input N and two output-fee CP venues, the executable output boundary is found by

\[
\max_{0\le a\le N}\ g_1(a)+g_2(N-a)
-c_1\mathbf{1}_{a>0}-c_2\mathbf{1}_{N-a>0},
\qquad g_i(z)=\frac{A_i z}{B_i+z}.
\]

Here A_i=(1-f_i) times the output reserve, B_i is the input reserve, and gas costs c_i are converted to output units using the observable reference. For the two-venue active subset, define d_i=sqrt(A_i B_i). Equal marginal output gives the exact interior candidate

\[
a^*=\frac{d_1(B_2+N)-d_2B_1}{d_1+d_2}.
\]

Clamp it to both capacities, and compare it with the feasible single-venue endpoints using the appropriate fixed costs. This is an elementary solution of this two-venue quote problem, not a new theorem. It guarantees weakly better **net quoted output at the same snapshot** because the single-venue candidates remain available. It does not guarantee better future LP wealth after inventories and demand respond. The fixed venue costs require active-subset enumeration; the whole dynamic problem is not asserted to be convex.

![The executable quote boundary: routing uses the same venues and capital as the single-venue baseline, with fixed gas and capacity limits included.](figures/combined/routing_boundary.png)

### Results with comparable outside liquidity

M/A/K denote the factors above. Cost is the marked, volume-weighted cost of **filled** orders. STARR share is its routed retail notional divided by all potential notional. Bidder P&L is for 30 sessions at the unchanged $100.40/day gross rent; it excludes the bidder's own arbitrage strategy.

| Arm | LP 95% tail loss | Filled cost, bps | Fill rate | STARR volume share | Bidder P&L |
|---|---:|---:|---:|---:|---:|
| Baseline | 11.088% | 153.57 | 30.10% | 3.61% | $-2,589 |
| M | 9.696% | 153.27 | 30.17% | 3.84% | $-2,624 |
| A | 11.088% | 153.64 | 30.08% | 3.56% | $-2,645 |
| K | 11.087% | 94.69 | 49.71% | 20.85% | $-1,730 |
| M+A | 9.696% | 153.30 | 30.15% | 3.82% | $-2,663 |
| M+K | 9.695% | 94.60 | 49.66% | 20.83% | $-1,761 |
| A+K | 11.087% | 94.78 | 49.73% | 20.86% | $-1,853 |
| M+A+K | 9.695% | 94.65 | 49.69% | 20.84% | $-1,850 |

**M supplies the risk reduction.** Baseline to M+A+K reduces absolute LP tail loss from 11.088% to 9.695%, about a 12.6% relative reduction. M alone accounts for almost all of this change. It is lower exposure to the modeled high-volatility assets, not a forecast of investment alpha. Mean absolute LP-return improvement has a paired confidence interval crossing zero. LP excess versus each basket's own HODL rises from +0.1479% to +0.1786%; those benchmarks hold different assets and must not be conflated.

**K supplies the trader and flow benefit.** Baseline to M+A+K lowers filled cost by 58.92bps, with paired 95% interval [-59.98,-57.86]bps, and increases fill rate by 19.59 percentage points, interval [19.30,19.88]. The filled-order cohort changes, so these averages are not the same-order guarantee. The separate same-snapshot quote comparison does provide a nonnegative routing gain under the stated objective and costs. STARR's potential-notional share rises from 3.61% to 20.84%, without adding capital exclusively to K.

**A adds little here.** Averaged over the other factors, the AS-inspired switch changes LP wealth by about -$0.31 per $1m, with interval [-$0.75,+$0.13]. It reduces fee-only bidder income by roughly $77. M+K slightly outperforms M+A+K on trader cost and bidder income. Full-range pools are repeatedly arbitraged near their reference price and the seat receives the fees, leaving this fee-only inventory controller little room to improve LP outcomes. A different inventory mandate, concentrated position, quoting architecture or parameter calibration could change that result.

![Combined outcomes on matched paths. M reduces modeled LP exposure risk; K improves execution where liquidity is fragmented. The deep external venue changes the commercial conclusion.](figures/combined/combined_outcomes.png)

### Where the combination does not solve the problem

With the **deep outside venue**, execution already costs about 5.5bps, more than 95% of orders fill, and STARR receives only about 0.07% of potential notional under M+A+K. The routing improvement is approximately 0.001bps. Minkowski optimization correctly routes almost everything elsewhere; it cannot make STARR valuable merely by adding a sophisticated label. Both outside pools are assumed to trade the identical basket, including its alternative M composition. A real router must verify that such liquidity exists or include executable basket mint/redeem and underlying-token routes, with their costs and permissions; changing weights does not create an outside market.

The correlation/crash stress still produces about **17.77% LP tail loss** with M+A+K, versus 19.51% for the comparable-depth baseline. These are 30-session losses on only three tail paths. The combination has not established a safe moderate-risk product. Cash/issuer risk, real token-basket basis, executable hedges, and actual formation/redemption costs remain missing.

The closure stress now does more than the original proxy: the outside venue is unavailable for 48 hours, both modeled arbitrage hedges are disabled, the observable reference is stale, and STARR freezes after the modeled 25-hour grace. It remains a synthetic disruption, not an exchange-calendar replay. Bounds that protect LPs can also remove availability precisely when traders need it.

### Can the seat economics become feasible?

Negative P&L at the fixed rent does not prove the design impossible. A postprocessing screen compares the initial training-based full-range diffusion LVR proxy with the maximum rent supported by mean fee claims after operations. These are **gross-rent intervals before buffers, required returns and keeper costs**, not solved auction equilibria:

| Comparable-depth normal arm | Indicative LP floor/day | Mean fee-only rent ceiling/day | Interval before buffers? |
|---|---:|---:|---|
| Baseline | $43.44 | $14.09 | No |
| M only | $33.03 | $12.94 | No |
| K only | $43.44 | $42.74 | No |
| M+K | $33.03 | $41.71 | Yes, narrow |
| M+A+K | $33.03 | $38.72 | Yes, narrower |

At the current maximum keeper cost, the M-based floor would increase to about **$34.23/day** before any additional uncertainty buffer or risk premium. In the deep-liquidity regime, the M+A+K ceiling is only about $5.74/day against the $33.03 pre-keeper floor: this screen is infeasible there.

The LVR floor is a rebalancing-relative diffusion proxy, not an HODL-profit guarantee. At fee-only mean break-even rent, M+K's gross simulated HODL surplus is only about **$25 per $1m** over 30 sessions; a $36 keeper deduction erases it. That is far too narrow to advertise as sustainable yield. Manager-owned arbitrage, endogenous bidder exit, correlated bad periods, fee/rent recalibration, gas, risk premia and LP capital costs need explicit treatment before any economic claim.

### Product decision from the combined experiment

Prototype **risk-aware basket construction plus a router that proves its quote against the best reachable single venue**. Retain hard inventory and freshness limits, and treat AS fee control as an optional component that must earn its complexity in replay data. Separately redesign rent/fee participation so LP protection and bidder viability can coexist.

The useful mathematical result is a precise composition of three tasks: constrained allocation, inventory-aware quoting, and feasible trade aggregation. The present evidence supports two of those layers in this synthetic setting, with a narrow conditional rent window; it does not establish a new efficient-frontier theorem, deployment readiness, or medium-risk safety.

## 10. Follow-up: Markowitz, routing and collateral-backed recovery

**This combination addresses LP compensation more directly than a fee-only inventory rule, but the added income has a payer and an incentive cost.** In a fresh matched experiment, M+K+recovery improves LP outcomes and filled execution in the comparable-depth regime. Correctors retain much less profit, price correction slows, and wrong settlement prices can transfer money from honest users to LPs. A demonstrated splitting strategy also reduces collected recovery. These are central mechanism constraints, not implementation details.

### Joint experiment and capital commitment

The separate files `recovery_model.py`, `run_recovery.py` and `test_recovery.py` preserve both previous experiments. Four arms isolate the incremental design: **baseline** (equal-weight risky basket, best single venue), **MK** (Markowitz and split routing), **R** (baseline plus recovery), and **MKR** (all three). AS is off. We ran **4,000 policy/path evaluations**, using 200 independent normal paths per liquidity regime and 60 per stress. Normal CVaR uses ten tail paths; stress CVaR uses three. New test seeds are 70000-70199, so numerical levels should not be compared directly with Section 9.

The experiment retains 20% basket cash, the trained 50/15/35 risky weights, matched underlying innovations and potential orders, $1m STARR liquidity, and either $1m or $200m outside liquidity. Both venues retain reserves and separate fee claims. Every arm can reach the same venues. Initial baskets are already formed, with no rebalancing or construction cost. Rent remains $100.40 per synthetic 24-hour session, fees remain fixed, and **$1.20/session keeper cost is now deducted explicitly**. The run recorded repository snapshot `20d32ed`; full source hashes and assumptions are in `results/recovery/metadata.json`.

Recovery adds two persistent accounts: **$5,000 corrector cash and $5,000 aggregate user-funded retail escrow**, additional to LP TVL. The same cash endowments exist but remain uncommitted in R-off arms. Each STARR leg must reserve a 2% cash bond on observable input notional plus settlement gas before execution. Insufficient available collateral limits or excludes the STARR leg; an outside route may remain available. No unfunded fallback exists. A zero-collateral fresh address cannot bypass admission, but a new funded address remains possible.

Settlement normally occurs after **six hours**, with three overlapping two-hour trading steps. Corrector cash can grow only from its actual realized hedge profit after execution gas; future profit cannot fund the initial bond. Retail escrow has no topups: charges, settlement gas and funding costs reduce users' wealth. The model assumes atomic access to swap principal and a hedge at the latent fair price except during closure; posted collateral does not finance that principal. This favorable hedge assumption is material.

### A bounded, currency-consistent recovery rule

This is a simplified **BRO-inspired marginal-value rule**, not a reproduction of [BRO-AMM's logarithmic rule, reputation, parking controller or guarantees](https://github.com/peersky/ammbro/blob/main/paper.rendered.md). For input z, a fixed-fee CP output curve is g(z)=Az/(B+z), where A already includes the output fee. Let input and output prices in dollars be P_in and P_out. Retain a 2bps margin m plus a 1bp benchmark tolerance epsilon:

\[
\begin{aligned}
h&=\min\!\left(z,\max\!\left(0,\sqrt{\frac{P_{out}AB}{P_{in}(1+m+\epsilon)}}-B\right)\right),\\
C(z)&=\max\{0,\ P_{out}g(h)-P_{in}(1+m+\epsilon)h\},\\
C_{paid}(z)&=\min\{C(z),\ b(z)\}.
\end{aligned}
\]

For a buy, P_in=1 and P_out is the basket reference; for a sell, P_in is the reference and P_out=1. This integrates the positive marginal economic surplus above the allowance. It applies by trade direction and edge, including retail, rather than by a bot label. Fees are not subtracted twice. The bond b is based on observable input value at the decision instant; the confirmed benchmark may differ.

The settlement benchmark refers to **the trade's decision instant**, revealed later, not the price six hours afterward. Quotes and correction sizing see the current observation, never future benchmark noise. At maturity, LPs receive only collected cash; unused bond returns. Assessed surplus above the bond is **unrecovered surplus, not debt, a default or an LP receivable**. Normal benchmark noise has 0.5bp standard deviation; a separate unanticipated basis stress adds 2%.

Full 15% annual funding cost accrues on idle plus locked committed account cash. Unpaid funding remains a liability and reduces admission capacity. The account conservation identity is

\[
B_{free}+B_{locked}=B_{initial}+\Pi_{realized}
-C_{paid}-G_{settlement}-F_{paid}.
\]

Net account equity additionally subtracts unpaid funding liabilities. Routing uses anticipated collectible charges, gas and a conservative marginal lock-cost heuristic; actual P&L charges full committed-capital funding once. This is not an exact financing equilibrium. Remaining trades settle in a terminal runoff with frozen marks and no new orders or rent, while funding continues until the final release. Pending recovery is never treated as cash before settlement.

After recovery costs, the earlier closed-form CP split is only a candidate. We retain feasible single-venue routes, capacity endpoints, the ordinary CP solution and a 17-point grid with two local refinements; correctors can choose zero. The result is the **best evaluated candidate**, not a proven global optimum. Against 20,001-point reference grids on 24 snapshots, observed objective shortfalls were $0 for routing and at most $0.00284 for correction sizing. Those observations are not universal error bounds.

### Results: value increases, but price correction slows

The following normal results use comparable outside liquidity. LP excess is relative to each arm's own HODL basket over 30 sessions. Tail loss is absolute LP CVaR95. Costs include execution, collected retail charges, settlement gas and committed user funding, divided by filled notional. Fill cohorts can change.

| Arm | LP excess vs HODL | LP tail loss | Trader cost, bps | Fill rate | STARR volume share |
|---|---:|---:|---:|---:|---:|
| Baseline | +0.1427% | 10.486% | 152.54 | 30.04% | 3.57% |
| MK | +0.1821% | 9.232% | 95.03 | 49.68% | 20.80% |
| R | +0.5225% | 10.109% | 133.98 | 34.22% | 11.69% |
| MKR | +0.6879% | 8.730% | 90.47 | 50.53% | 21.94% |

Adding recovery to MK increases LP excess by **0.5058 percentage points**, paired 95% interval [0.4997,0.5118]. Filled cost falls by **4.56bps**, interval [4.26,4.87], and fill rate rises by **0.844 percentage points**, interval [0.697,0.992]. These intervals describe synthetic path uncertainty, not parameter uncertainty or market evidence.

| Normal comparable arm | LP cash collected | Corrector net P&L | Fee-seat bidder P&L | Mean price gap, bps | Skipped corrections |
|---|---:|---:|---:|---:|---:|
| Baseline | $0 | $2,482 | $-2,590 | 11.80 | 0% |
| MK | $0 | $5,670 | $-1,762 | 11.25 | 0% |
| R | $3,791 | $615 | $-2,392 | 42.24 | 58.16% |
| MKR | $5,055 | $338 | $-1,920 | 40.35 | 45.24% |

The LP collects **$4,507 from correctors and $549 from retail users** under MKR. Another $341 is assessed but unrecovered. Total committed-capital funding costs $123; settlement service costs $33. The corrector's mean $338 net profit is 6.77% of its initial $5,000 cash over the experiment, conditional on favorable principal/hedge access. The seat bidder remains a separate fee-only role and loses money at the unchanged rent. Its own arbitrage strategy is not modeled.

Retail recovery is not subsidized by an imaginary router: the user account ends with about **$4,375 of its initial $5,000**, after charges, funding and service. Those costs are also included in the 90.47bps execution figure, without double-counting in the ledger. Lower filled cost results from the joint routing/inventory response and a changed filled cohort; adding a charge does not mechanically make an unchanged trade cheaper.

Price freshness deteriorates. The mean post-correction deviation rises from **11.25 to 40.35bps**, and its path-average 95th percentile rises from 23.56 to 180.36bps. About **45.24%** of opportunities profitable under the ordinary no-recovery hedge objective are skipped; some other corrections become partial. This metric exposes the price-discovery cost of recovery, rather than declaring every skipped correction socially desirable. Marked LP wealth is not executable liquidation value. All primary paths permit only one STARR correction per step.

![Finite collateral recovery improves the comparable-depth LP result but increases price deviation. The deep venue remains a difficult business case.](figures/recovery/recovery_outcomes.png)

### Rent can be repriced, but an accounting interval is not equilibrium

Because rent is an internal bidder-to-LP transfer at fixed behavior, the simulated outcomes give a mean HODL-neutral floor and fee-only bidder ceiling. With initial LP capital V, T sessions, current rent R0 and terminal fee claims Q,

\[
\begin{aligned}
R_{floor}^{raw}&=R_0-\frac{V\,\overline{(r_{LP}-r_{HODL})}}{T},\\
R_{floor}&=\max(0,R_{floor}^{raw}),\\
R_{ceiling}&=\frac{\overline{Q}-C_{operations}}{T}.
\end{aligned}
\]

Unlike Section 9's diffusion LVR proxy, this floor comes from the simulated HODL comparison and includes keeper costs and actual recovery. It still excludes required risk premia, endogenous entry, strategic splitting and behavioral changes after rent adjustment.

| Regime / scenario / arm | Nonnegative floor/day | Fee-only ceiling/day | Mean interval? |
|---|---:|---:|---|
| Comparable normal MK | $39.70 | $41.65 | Narrow |
| Comparable normal MKR | $0.00 | $36.39 | Yes; raw floor $-128.88 |
| Comparable crash MKR | $34.03 | $34.57 | Extremely narrow |
| Comparable thin-capital crash MKR | $75.64 | $26.70 | No |
| Deep normal MKR | $8.92 | $3.72 | No |

For illustration only, changing comparable normal MKR rent to **$20/day** transfers $2,412 back to the bidder over 30 sessions. LP excess becomes about **+0.4467%** of $1m, bidder profit about **+$492**, and corrector profit remains about **+$338**. This is exact postprocessing under unchanged behavior, not a simulated auction, entry equilibrium or guarantee. It also does not make all participants better off: recovery is largely funded by reduced corrector profits.

### Stress, collateral overlap and strategic response

The remaining results prevent a production-safety conclusion:

- **Deep outside liquidity:** MKR filled cost is 5.72bps versus MK's 5.54bps. Only 1.90% of potential retail notional reaches STARR. The corrector loses about $50 after costs and every normal test path has negative corrector P&L. Recovery does not rescue a venue without a competitive role.
- **Correlation/crash:** comparable MKR tail loss is **17.70%**, despite improving on MK's 18.27%. Recovery collects $5,982 while $4,734 remains unrecovered. This does not meet an established moderate-risk mandate.
- **Thin capital:** reducing each account to $500 on the same crash paths lowers collection to $4,746, fill to 44.81%, and raises cost to 100.48bps, versus MK's 47.75% fill and 99.23bps. The mean rent interval becomes empty. Capital requirements affect availability, not just a financing line item.
- **Wrong benchmark:** an unexpected +2% settlement basis produces $9,290 of collection, including **$6,611 of overcollection relative to the fair-benchmark rule**. Retail charges reach $3,995, all-in cost 117.26bps and corrector P&L about $-490. The apparently stronger LP return is partly mischarging. The model does not adapt expectations to persistent bias, so this is a failure probe rather than a stable equilibrium.
- **Settlement delay and closure:** a 48-hour delay creates more overlapping locks and keeps capital committed longer; comparable MKR still collects about $4,999 in this parameterization. With a 48-hour external-venue/hedge closure, stale observations and a 25-hour STARR freeze, its mean price gap reaches 52.34bps. Neither case reproduces a complete exchange calendar, oracle dispute process or executable redemption market.

The benchmark must be an executable or defensibly bounded basket/token value, not automatically underlying-stock NAV. [Robinhood's documentation](https://docs.robinhood.com/chain/stock-tokens/) distinguishes tokenization windows and authorized primary-market participants from secondary onchain trading. Legitimate basis outside those windows could otherwise be charged as harmful flow.

![One MKR path under delayed settlement. Top: only the aggregate user escrow account, with simultaneous free and locked balances. Bottom: cumulative cash collected from both user and corrector accounts. The chart shows the trading period; terminal settlement runoff is excluded.](figures/recovery/collateral_timeline.png)

**Capped collection is not split invariant.** Although the raw marginal integral is additive along the same CP path, the sum of min(charge,bond) over separate legs need not equal collection on one aggregate trade. On a +25% price-gap diagnostic with $58,736 input and $6,882 raw assessment, one trade collects $1,174.73. Eight equal sequential pieces collect $1,123.46. After additional execution and settlement gas, corrector profit increases by **$47.07** and LP recovery falls by **$51.27** (4.36%). Total prefunding is about $1,180, within the modeled $5,000 account.

This is a demonstrated profitable response omitted from the main paths, not a universal exploit bound. The primary results are therefore optimistic with respect to strategic splitting. Pooling by address alone would not fix it because fresh funded addresses can split. A future design needs an identity-independent collateral/charge rule, such as a defensible funded charge bound or cumulative-exposure rule, with its own proof, gas costs and availability analysis. That remedy has not been implemented or tested here.

### Decision for the next prototype

**M+K plus funded LP-directed recovery is a stronger research candidate than M+K plus the tested fee-only AS control.** Allocation reduces a component of exposure risk, routing improves accessible execution, and actual recovery creates an LP cash flow. The case is conditional on fragmented comparable-depth liquidity, a correct benchmark, enough committed capital, viable correctors and a repriced seat.

Keep M+K as the product foundation. Before incorporating recovery, resolve the splitting weakness and benchmark basis, then jointly replay the revised mechanism with strategic correctors, finite capital, venue availability and a declared price-freshness limit. Evaluate LP risk, trader all-in cost/fills, bidder entry and corrector viability together. The current experiments establish neither an all-role Pareto improvement nor medium-risk safety, and none of this research code is a production hook or a new mathematical theorem.

## 11. Research plan for returning arbitrage proceeds to LPs

**Decision for December 3.** Explore a pool-specific auction that returns part of an arbitrage opportunity to LPs. Advance to capped LP coverage only if the auction improves LP outcomes after accounting for trader execution and bidder costs. This authorizes inclusion in the research plan. Feasibility, implementation and deployment require separate decisions. Section 10 tested collateral collected from traders and correctors. This proposal instead asks bidders to pay for execution rights and, in a later experiment, fund coverage themselves.

### Stage 1 — auction one opportunity in one pool

Specify the eligible pool, trigger, trade direction, maximum size, reference price and expiry before accepting bids. Competing bidders offer a USDG transfer for one bounded execution opportunity. A v4 hook would admit the winning execution only if its pool action and funded payment settle atomically. The right expires automatically. Define a permissionless ordinary execution path at expiry, subject to the existing safety freeze. Keep LP exits available. A hook can govern its pool's callbacks. It cannot grant chain-wide ordering priority or prevent trading elsewhere.

The existing seat assigns fees in exchange for rent. It grants no arbitrage priority. Model the seat holder and winning executor as different actors first. Credit each actor only the rights they acquire. In an illustrative combined-role epoch, $1,000 gross arbitrage plus $200 of seat fees, less $650 auction payment, $100 rent and $150 execution and hedging cost, leaves $300 before capital cost and any coverage payout. If they are separate bidders, the executor cannot budget the seat fees. Value every asset and transfer once in the same currency.

### Stage 2 — price limited coverage for an enrolled LP cohort

Only after Stage 1 passes, freeze eligible LP shares, range, initial inventory, benchmark, epoch and claims deadline at enrollment. Model a segregated USDG reserve for each epoch. Define an aggregate payout equal to the lesser of its locked reserve and positive benchmark shortfall. Allocate that single amount pro rata to eligible shares. Across unsettled epochs, outstanding maximum liabilities must fit within independently funded reserves. Specify how exit or transfer affects claim ownership before admission.

Compare two triggers. Actual LP wealth includes inventory, fees, rent and auction proceeds once each, before any coverage payment. It captures actual outcomes but lets participants influence the measured shortfall. The first candidate for simulation uses independently sourced prices and a fixed reference LP position with predefined range and income assumptions. Its difference from actual LP experience is **basis risk** and must be measured. Holding the initial assets is the comparator here. LVR uses a rebalancing comparator. Neither the payout nor returned arbitrage proceeds guarantee principal or a trader's protection from sandwiches.

### Failure modes and decisions

| Priority | What could fail | Decision or falsifying check |
|---|---|---|
| 1 | An ordinary swap can perform the same correction. Reserving every swap instead delays or censors users. | Define eligibility the hook can verify without inferring trader intent. Stop if equivalent executions bypass payment or enforcement requires indiscriminate gating. |
| 2 | The winner disappears, or sequencer inclusion arrives after its window. | Replay no bids, late execution, reverts and withheld execution. Reject a design requiring the winner or operator to release the pool. Measure user delay through fallback. |
| 3 | A v4 donation rewards current in-range liquidity. It can miss earlier exposed LPs or reward late entrants. | Decide who earned each Stage 1 payment, separately from Stage 2 claimants. Reconcile entries, transfers and exits against that rule before choosing donation or a separate claim ledger. |
| 4 | The seat holder already owns fees. Outside venues take the order flow, or hedges and redemption are unavailable, leaving the executor unable to fund competitive bids. | Price both roles after rent, payments, gas, hedging, capital cost and expected payouts. Include zero and one bidder, issuer redemption limits and closed hedge venues. Stop if viability depends on free hedging or double-counted fees. |
| 5 | A daily grade cannot identify a fresh execution price. After hours, stock NAV can differ from the executable token price. A revised observation or reorg can change settlement. | Declare data source, freshness, market calendar, finality and maximum waiting time. Test stale and conflicting reports and define reserve release during prolonged outages. Reject settlement that treats an unavailable hedge as executable. |
| 6 | An LP and executor can influence actual pool wealth or the terminal inventory. External valuation alone does not remove that incentive. A parametric claim can instead pay the wrong cohort outcome. | Compare combined participant profit after all costs under adversarial flow. Stop actual-wealth settlement if losses can profitably be manufactured. Stop the reference design if observed basis exceeds a predeclared tolerance. |
| 7 | Overlapping epochs pledge the same funds. Withdrawals or transfers can duplicate claims. Capital can also sit idle for long settlement windows. | Reconcile liabilities against segregated USDG through simultaneous claims, exits, delayed settlement and runoff. Any reserve deficit or duplicate payment fails. Include locked capital time in bidder returns. |
| 8 | LPs appear better off because traders receive worse prices, fills fall or the auction hides a long wait. | Compare identical inputs across all four arms below. Stop if incremental LP gains require trader harm beyond the declared execution limits. |

### Evidence needed to advance

Replay vanilla v4, current STARR, STARR with recapture, and conditionally STARR with recapture plus coverage. Hold initial liquidity, external price paths, incoming orders and outside venues fixed. Let routing, fills, bidding and hedging respond to each mechanism. Include a price jump with two independent bidders and repeat with no bidder, one bidder, thin liquidity and a closed hedge venue. Report trader net execution, fill rate and delay, LP net wealth and downside, separate seat and executor net returns, winning payment and claim coverage. Match external payments to receipts and bidder outflows. Internal fee growth or accrued fees alone cannot prove that independent capital reached LPs. The [PoolManager interface](https://github.com/Uniswap/v4-core/blob/main/src/interfaces/IPoolManager.sol) documents both just-in-time donation capture and self-donation fee inflation. Set numerical limits for execution harm, basis and capital before observing results. Advance only with positive incremental LP value, viable bids and acceptable execution versus current STARR on the declared target market. No outcome for these arms has been measured.

v4 hooks and custom accounting are candidates for pool enforcement. The V4Quoter and SDK can estimate routes, and Universal Router and Permit2 can support execution and approvals. ERC-6909 claims are an optional balance representation. None establishes inclusion priority. UniswapX support on Robinhood does not establish routing through this hook or LP compensation. Compare the economic rights sold against [am-AMM](https://arxiv.org/abs/2403.03367), [Medallion](https://charmfinance.github.io/medallion-contracts/medallion-whitepaper.pdf) and [Angstrom](https://github.com/SorellaLabs/angstrom). Angstrom's Ethereum builder and staked-controller assumptions would need separate validation on Robinhood. Any novelty claim depends on an identifiable difference and measured benefits.

The [investor allocation preview](../../docs/investor-analytics.md) remains read-only. Existing baskets have immutable units and migration to a new version is opt-in. LP proceeds and manager income belong to their respective roles and never enter the basket investor's projected return.

## Verification and reproducibility

The original suite passes 11 tests; the combined suite adds 10 tests for routing optimum, capacity/gas, causal decisions, matching and accounting. The original 5,440 AMM evaluations have maximum marked-transfer residual below $0.000000001. The new 5,600 combined evaluations have maximum residual about $0.000000065, including the $200m outside pool. The finite-collateral suite adds 13 passing tests for maturity, cash conservation, admission, funding liabilities, currency units, capped splitting, approximate routing, causal information and terminal accounting. Its 4,000 evaluations have maximum marked-transfer residual $0.000000071, account-identity residual $0.000000000042 and no pending collateral after runoff. This validates numerical accounting in these models, not smart-contract security. Source hashes and versions are in metadata. Run commands, complete outputs and artifact descriptions are in [README.md](README.md). Production contracts were not modified, deployed or committed.

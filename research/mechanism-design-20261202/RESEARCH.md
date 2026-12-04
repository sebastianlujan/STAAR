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

# STARR product map

What STARR is from the user's side: who uses it, what each person can do, how money moves, and what is still missing. For contract internals, see [Architecture](../architecture.md).

> **Status.** Nothing is deployed. Everything here runs on a Robinhood Chain mainnet fork, in tests and in an anvil demo. Fees, rent floors and durations are placeholder parameters until the LVR study calibrates them.

## What STARR is

**STARR gives each curated basket of tokenized stocks on Robinhood Chain a verifiable onchain risk grade, and that grade sets the basket pool's swap fee and the rent floor for its manager seat.**

Retail thematic basket apps sell a story, such as "AI leaders" or "dividend payers", but they show no risk level anyone can check. STARR grades each basket from A+ to D- using Chainlink stock prices. The grade is computed onchain, and no owner remains after deploy. The grade then prices the market: a riskier basket charges a higher LP fee, and whoever wants to manage it must pay a higher rent, which goes to the LPs. If the data goes stale, trading stops, but LPs can always withdraw. In one line: *Basket apps sell the story. STARR prices the risk.*

## Personas

| Persona | Does | Earns or pays | Built or planned |
|---|---|---|---|
| **Investor / holder** | Browses baskets by theme, grade (A+ to D-), fee, volatility and beta. Sees the risk before buying. Buys the basket token in one swap with USDG, holds it and sells it. | Pays the LP fee for the basket's grade and a manager fee of at most 5 bps on each swap. | Swap path and fees: built. Basket token and app: planned. |
| **LP** | Picks basket pools by grade, which works as a risk menu. Adds liquidity, and removes it at any time, even while the pool is frozen. | Earns the LP fee (0.05% to 0.60% by notch), the seat rent as it drips, and the 5 bps manager fee while no manager is seated. | Built, for one pool. |
| **Curator / manager** | Designs a themed basket. Bids for its pool's 1-day manager seat and sets the manager fee rate. | Pays rent of at least the floor for the grade (10 to 120 USDG per day). Earns up to 5 bps of all swap volume during the term. | Seat auction, rent and fee: built. Basket design through a factory: planned. |
| **Keeper (anyone)** | Calls `sample(hints)` each weekday, `poke(basket)` for each basket, and `drip()` every hour. | Pays gas. Earns nothing today. | Functions built and permissionless. Keeper bot and incentives: planned. |
| **Arbitrageur** | Mints or redeems basket tokens at net asset value (NAV) and trades the pool back toward NAV. | Earns the gap between the pool price and NAV. | Planned: needs the basket vault. |
| **Integrator** (wallets, other basket apps) | Reads `riskOf(basket)` to show a verifiable grade badge. | Free onchain read today. A paid badge or API is a business option. | `riskOf` built. Web API planned. |

## Today vs the multi-basket product

| Aspect | Today (fork-tested) | Multi-basket product (planned) |
|---|---|---|
| Baskets | One demo basket, `FixedBasket`: QQQ, NVDA and TSLA graded against SPY. | Many curated baskets, each with its own grade. |
| Pool | One SPY/USDG pool. Its fee follows the QQQ/NVDA/TSLA basket's grade, so the pool does not trade the basket it is graded on. | One BASKET/USDG pool per basket, trading the basket token itself. |
| Basket token | None. `FixedBasket` only lists legs and units. | `BasketVault` mints and redeems a basket token in-kind. |
| Risk oracle | One `StarrRiskOracle`. It already grades any basket address through `poke(basket)` and `riskOf(basket)`, and samples each asset once. | The same oracle, shared by every basket. |
| Hook and seat auction | One `StarrHook`, bound to one pool. It deploys its own `StarrSeatAuction`. | One hook and one auction per basket, created by a factory. |
| Creating a basket | Edit and run the deploy script. | A basket factory and registry for curators. |
| Asset list | Locked after deploy: three legs plus the SPY market feed. | Open question: adding stock tokens needs a new oracle or a registry redesign. |
| Keeper | Manual calls in tests and the demo. | A keeper bot, ideally with incentives. |
| Fees and floors | Placeholders. | Calibrated by the Python sim and the LVR study. |
| Network | Robinhood Chain fork and anvil demo. | Live on Robinhood Chain (4663). |

## Diagrams

Every diagram uses the same legend: **green** = built (fork-tested), **amber dashed** = planned, **grey** = external (deployed by others), **blue** = a person or user role. To edit a diagram, open its `.excalidraw` file at [excalidraw.com](https://excalidraw.com) (menu > Open), then regenerate the `.svg` preview.

### 1. What is STARR

![STARR system context: personas around the STARR contracts and external systems](diagrams/01-what-is-starr.svg)

Source: [01-what-is-starr.excalidraw](diagrams/01-what-is-starr.excalidraw)

- **Top row: people who trade.** Investors buy and sell through a basket app (planned) that swaps on Uniswap v4. LPs add and remove liquidity there. Arbitrageurs keep the basket token near NAV by minting or redeeming at the Basket Vault (planned).
- **Middle: one set per basket.** On each swap the PoolManager calls `StarrHook`. The hook reads the grade with `riskOf` to pick the LP fee, or reverts when the grade is frozen, and mints the manager fee as claims to the seat auction's current beneficiary.
- **Right: the curator** designs the basket (planned) and bids rent for the seat. `drip()` donates the rent, and any fee escrowed while no manager is seated, to in-range LPs through the PoolManager.
- **Bottom: the shared oracle** reads Chainlink stock feeds and checks each round hint onchain. Keepers (anyone) call `sample`, `poke` and `drip`. Integrators and the grade card page read the grade.

### 2. Many baskets, one oracle

![One shared oracle grading three illustrative baskets, each with its own token, pool, hook and seat auction](diagrams/02-multi-basket.svg)

Source: [02-multi-basket.excalidraw](diagrams/02-multi-basket.excalidraw)

- **The oracle is already multi-basket.** `poke(basket)` and `riskOf(basket)` take any basket address. Each asset is sampled once, so a leg held by two baskets (TSLA and NVDA here) costs one sample.
- **Only the hook and the seat auction are bound to one pool.** Multi-basket STARR is one oracle plus, per basket, a basket token, a BASKET/USDG pool, a `StarrHook` and a `StarrSeatAuction`. A factory (planned) creates that set.
- **Each basket's own grade sets its own prices.** With the placeholder schedule: grade A (notch 1) gives a 0.10% LP fee and a 20 USDG floor, grade C (notch 7) gives 0.40% and 80 USDG, grade D (notch 10) gives 0.55% and 110 USDG.
- **The three baskets are illustrative.** Grades are examples, not measured results. Every leg must be in the oracle's asset registry, which is locked after deploy.

### 3. Flows

![Four flows: daily grade loop, buy or sell a basket, seat auction and rent, freeze and exit](diagrams/03-flows.svg)

Source: [03-flows.excalidraw](diagrams/03-flows.excalidraw)

- **A. Daily grade loop.** After 21:05 UTC each weekday, anyone calls `sample(hints)`. The oracle checks that each hint is the feed's last round at or before 21:05, then updates EWMA variance and beta against SPY. `poke(basket)` stores the notch (0 = A+ to 11 = D-) and a frozen flag. A worse grade applies at once; a better one waits 5 days.
- **B. Buy or sell.** The router calls the PoolManager. `beforeSwap` reverts if the grade is frozen, else it sets the LP fee for the notch. `afterSwap` takes the manager fee, at most 5 bps of the swap's unspecified currency, as ERC-6909 claims. Receiving a basket token needs the vault (planned).
- **C. Seat auction and rent.** The first bid of at least `minRent(notch)` opens a 15-minute auction. Each new bid must beat the high bid by 5%, and a bid in the last 5 minutes moves the end to 5 minutes after it. Outbid funds are pulled with `withdrawRefund()`. Anyone can `settle()`. The winner holds the seat for 1 day at the 5 bps cap and may lower it with `setRate`. Rent vests over the term, and each `drip()` donates at most one hour of it, plus the escrowed fees, to in-range LPs.
- **D. Freeze and exit.** A missing poke (25 hours, 73 hours from Saturday to Monday), lagging sampling, a stale feed, a paused token or a never-poked basket makes `riskOf` read frozen. Swaps and bids revert. LP add and remove, `settle`, `drip` and refunds still work. Trading resumes once the cause clears and a keeper catches up (one `sample` per missed day) and pokes.

### 4. Money flows

![Who pays whom: trader, LPs, manager, seat auction escrow and the optional business fees](diagrams/04-money-flows.svg)

Source: [04-money-flows.excalidraw](diagrams/04-money-flows.excalidraw)

- **Every swap pays two fees:** the LP fee for the notch, which goes to in-range LPs, and the manager fee.
- **Seated:** the manager earns the manager fee as claims. **Unseated:** the hook still charges 5 bps, and the auction escrows it and drips it to LPs.
- **The manager pays rent** of at least the floor into escrow, and `drip()` passes it to LPs.
- **Protocol take today: none.** The dashed amber boxes are business options, not built.

## Economics

### Money flows

| Flow | From → to | Size (placeholder parameters) | State |
|---|---|---|---|
| LP fee | Trader → in-range LPs | 500 + 500 × notch pips: 0.05% (A+) to 0.60% (D-) | Built |
| Manager fee, seated | Trader → manager, as ERC-6909 claims | 0 to 5 bps, set by the manager with `setRate` | Built |
| Manager fee, unseated | Trader → auction escrow → LPs via `drip()` | 5 bps | Built |
| Seat rent | Manager → escrow → LPs via `drip()` | At least 10 × (notch + 1) USDG per 1-day term: 10 to 120 USDG | Built |
| Protocol take | None | None. No owner after deploy. | By design |

What each side gets:

- **LPs** get paid more on riskier baskets: a higher fee and a higher rent floor. The intent is to cover the higher LVR and adverse-selection risk. The LVR study will set the actual numbers.
- **Managers** buy the right to earn on flow. Only baskets with real flow clear the floor.
- **Investors** see the grade before buying, and the fee for each grade is fixed and public.

### Manager break-even

A manager breaks even when the fee it earns covers the rent: daily volume × rate ≥ daily rent. At 5 bps, the daily volume needed is rent ÷ 0.0005, which is 2,000 × rent.

| Grade (notch) | Rent floor per day | Daily volume needed at 5 bps |
|---|---|---|
| A (1) | 20 USDG | 40,000 USDG |
| B+ (3) | 40 USDG | 80,000 USDG |
| C (7) | 80 USDG | 160,000 USDG |
| D (10) | 110 USDG | 220,000 USDG |
| D- (11) | 120 USDG | 240,000 USDG |

- These are placeholder parameters. Volume is counted in the swap's unspecified currency, read here as USDG-equivalent. Gas and the manager's own costs are ignored.
- A manager that lowers its rate below 5 bps needs more volume to break even.
- **Takeaway:** seats only clear on baskets with real flow, and risky baskets need more of it. With no bidder, LPs still collect the 5 bps.

### Business options

These are options with trade-offs, not decisions.

| Option | How it earns | Trade-offs |
|---|---|---|
| **(a) App or front-end fee** | A small platform fee on buy, sell and rebalance in a STARR app. Retail thematic basket apps typically charge around 0.2% on open, rebalance and close. | Familiar to retail users and needs no contract change. It stacks on top of the onchain fees for the same trade, and it only earns on the app's own flow. |
| **(b) Grade badge or API** | Other basket apps show a story but no verified risk level. They could license a STARR grade badge or API. | Builds on the core asset and on every basket app's flow. `riskOf` is a free public read, so a paid layer must add convenience (history, alerts, uptime guarantees), not access. |
| **(c) Protocol cut of seat rent** | A share of each rent payment goes to a treasury. | Recurring and fully onchain. It takes from LPs, weakens the "rent goes to LPs" pitch, and needs a recipient fixed at deploy to keep "no owner after deploy". |

## Gaps and open questions

| Gap | Why it matters |
|---|---|
| **No basket token (`BasketVault`)** | Investors cannot buy a basket yet. The demo pool is SPY/USDG, and its fee comes from a different basket's grade. |
| **No basket factory or registry** | Each new basket means a hand-run deploy. Curators have no self-serve path. |
| **Asset registry locked after deploy** | New stock tokens need a new oracle or a registry redesign. Open question: how do curators add legs without adding an owner? |
| **No keeper and no keeper incentives** | Without a keeper the grade goes stale and every pool freezes (fails closed). Open question: who pays for `sample`, `poke` and `drip`? |
| **Rent is paid in the pool's currency1** | For a BASKET/USDG pool, USDG must sort as currency1, or the floors are quoted in basket tokens. Open question: fix the token order, or let the auction take the rent token as a parameter. |
| **Fees and floors are placeholders** | The Python sim and LVR study are not built. Fees are immutable, so a new schedule means a new hook and pool. |
| **No rebalancing rules** | Undecided: who rebalances a basket, how often, and how a weight change affects the grade and the pool. |
| **No fundamentals reporter** | The planned distance-to-default notch (at most one step) is not built. |
| **No web hints API** | Keepers must compute round hints themselves. |
| **Manager claims have no redeem helper** | The manager redeems ERC-6909 claims through its own `unlock` call. |
| **Drip timing** | A just-in-time LP added right before a `drip()` can still share one 1-hour window of rent. |
| **Fixed manager fee cap** | The 5 bps cap is the same for every grade. Scaling it by notch is a revisit item in [ADR 0007](../adr/0007-hook-fee-policy.md) and [ADR 0008](../adr/0008-seat-auction-rent.md). |
| **No live deploy** | Robinhood Chain (4663) deploy is dry-run on a fork only. |

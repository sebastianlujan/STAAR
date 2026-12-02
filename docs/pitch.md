# Pitch and demo video script

The 3-minute pitch and the 2-3 minute demo video for the UHI11 hookathon submission (deadline 3 December 2026). Every number cites the test, script output, sim table or PR it comes from. Recheck them against `develop` before recording.

## One sentence

STARR is one Uniswap v4 hook for tokenized-stock baskets on Robinhood Chain, where a single ownerless, onchain risk grade sets both the pool's swap fee and the rent a curator pays LPs for the pool's fee stream.

## Pitch (3:00)

Spoken text at about 150 words a minute. The source lines are for the presenter and are not read aloud.

### 0:00 Open

> Basket apps sell the story. STARR prices the risk. One onchain grade sets what traders pay and what LPs earn, in a Uniswap v4 pool on Robinhood Chain.

### 0:10 Problem

> Tokenized stocks trade on Robinhood Chain, and the easy product is a basket: one token for a theme. Someone has to make its market. A liquidity provider loses to arbitrage every time the price moves: for our Tech basket, at 35% volatility, about one and a half percent a year. A fixed fee tier cannot tell calm from wild, and basket apps show the theme, not the risk. LPs are underpaid exactly when risk is highest.

Sources: the QQQ + NVDA + TSLA basket's realized volatility of 34.6% and the yearly LVR of a full-range position, σ²/8 ([sim/README.md](../sim/README.md), Data and Model), so 0.346²/8 = 1.5% a year. A static fee ignores the grade ([ADR 0007](adr/0007-hook-fee-policy.md), Options Considered).

### 0:40 Solution

> STARR has three parts. The basket: an ownerless token backed in kind, minted from the stocks and redeemed for them. The grade: an oracle samples Chainlink stock feeds every weekday, tracks volatility and beta to SPY, and grades the basket from A-plus to D-minus. Better grades wait five days; a stale or paused feed freezes the pool, and LPs can still exit. The hook: one for every basket pool, charging each swap the current grade's fee. Then the fee stream is for rent. A curator wins a one-day seat at auction, takes the whole grade fee, and pays LPs a fixed rent that accrues continuously to the liquidity in range. LPs swap floating fees for fixed rent.

Sources: in-kind vault ([#102](https://github.com/sebastianlujan/STAAR/pull/102)); weekday grid, EWMA variance with λ 0.97, beta to SPY, 12 notches from A+ to D- ([architecture.md](architecture.md), section 2; [risk-oracle.md](risk-oracle.md)); 5-day hysteresis (`432_000` seconds in `Deploy._loadParams`); freeze 25 hours after the last poke, 73 hours from Saturday to Monday, while LP exits always work ([SECURITY.md](../SECURITY.md), Invariants); one hook for every pool ([#179](https://github.com/sebastianlujan/STAAR/pull/179)); 15-minute auction and 1-day term (`_AUCTION_DURATION`, `_TERM_DURATION` in [Deploy.sol](../contracts/script/Deploy.sol)); the whole grade fee to the seat ([#104](https://github.com/sebastianlujan/STAAR/pull/104)); continuous accrual ([#280](https://github.com/sebastianlujan/STAAR/pull/280), [#283](https://github.com/sebastianlujan/STAAR/pull/283)).

### 1:25 Why it is new

> What is new: one grade prices both sides. A riskier basket pays a higher swap fee, 0.01% to 0.15%, and its seat a higher rent floor, 10 to 150 USDG a day, never below the pool's own loss to arbitrage. Earlier seat auctions set the floor by duration or LP supply, or leave it at zero; earlier scoring hooks trust an outside rating. None prices fee and rent from one grade anyone can verify onchain.

Sources: fees of 100 to 1,500 pips and `minRent` of 10 to 150 USDG per 1-day term ([sim/README.md](../sim/README.md), Result; [#139](https://github.com/sebastianlujan/STAAR/pull/139)); floor `max(minRent(notch), lvrRent)` ([ADR 0014](adr/0014-lvr-priced-seat-floor.md), [#255](https://github.com/sebastianlujan/STAAR/pull/255)); prior art: Arbiter (UHI3), Bunni v2, BidDog, Veritas (UHI8) and Sage ([README](../README.md#prior-art)).

### 1:55 Proof

> It runs today on a fork of Robinhood Chain mainnet. One command deploys it, opens the Tech basket's pool at its net asset value, and smoke-tests it through the real UniversalRouter and PositionManager: every swap returns exactly its quote, and LPs earn exactly the grade fee. Seated, the curator earns the fee and LPs earn the rent. Invariant tests run two baskets side by side: claims equal fees, rent drains exactly, just-in-time liquidity earns nothing. A security review found no Critical or High; its one Medium is fixed. Fees are calibrated on real Chainlink data, 34 stock tokens are registered, and there is no admin key and no proxy.

Sources: `pnpm fork:up` ([#200](https://github.com/sebastianlujan/STAAR/pull/200)); pool opened within 1% of NAV ([#180](https://github.com/sebastianlujan/STAAR/pull/180)); swap output equals the V4Quoter quote and the LP fee equals `feeByNotch` within 2 wei ([Smoke.s.sol](../contracts/script/Smoke.s.sol), [#197](https://github.com/sebastianlujan/STAAR/pull/197)); seated claims equal the grade fee and the rent drips (`seat()` and `rent()` in [Demo.s.sol](../contracts/script/Demo.s.sol), `seated()` in Smoke.s.sol, #197); `invariant_Accounting` over two baskets ([StarrHookSequence.t.sol](../contracts/test/unit/hook/StarrHookSequence.t.sol), [#181](https://github.com/sebastianlujan/STAAR/pull/181), [#287](https://github.com/sebastianlujan/STAAR/pull/287)); review [#93](https://github.com/sebastianlujan/STAAR/issues/93): no Critical or High, M-1 fixed by #280 to [#291](https://github.com/sebastianlujan/STAAR/pull/291), Lows fixed by [#215](https://github.com/sebastianlujan/STAAR/pull/215); 113 grid days of feed closes ([sim/README.md](../sim/README.md)); 34 assets, 3 Tech legs plus 31 listed ([#266](https://github.com/sebastianlujan/STAAR/pull/266), Deploy.sol); no admin (`test_Deploy_LeavesNoWorkingAdmin` in [Deploy.t.sol](../contracts/test/unit/Deploy.t.sol), [ADR 0010](adr/0010-modular-singletons.md)).

### 2:35 Ask

> Try it now: open the fork, take test USDG from the faucet, and swap, provide liquidity or bid for the seat. Mainnet is one command, in review. We want the first curator and the first LPs for the Tech basket on Robinhood Chain.

Sources: faucet grant of 0.05 ETH, 2,500 USDG and 2 of each leg ([ops/fork/README.md](../ops/fork/README.md), Routes); `pnpm deploy:live` ([#347](https://github.com/sebastianlujan/STAAR/pull/347), open).

## Demo video (2:50)

### Live fork

Temporary and rebuilt each weekday, so its addresses change ([ops/fork/README.md](../ops/fork/README.md), Daily rebuild). Read them from `/config.json`.

| What | Where |
|---|---|
| Server | `https://beans-developments-superb-fold.trycloudflare.com` |
| Chain id | 466399, so fork signatures cannot replay on 4663 ([ADR 0010](adr/0010-modular-singletons.md)) |
| Config | `GET /config.json`: tokens, periphery, oracle, factory, baskets |
| Faucet | `POST /faucet` with `{"address":"0x..."}`: once per address, three per IP in 24 hours |
| Grade card | `/?rpc=https://beans-developments-superb-fold.trycloudflare.com/rpc&hook=<baskets[0].hook>` |

On 2 December 2026 the live fork read notch 10 (D), not frozen, `feeByNotch(10)` = 1004 pips and `minRent(10)` = 100.4 USDG (`cast call` through `/rpc`).

### Setup, off camera

Use a private machine, never the one behind the reviewers' tunnel: the scenes move anvil's clock for everyone on that fork.

```sh
cp .env.example .env                 # set STARR_FORK_URL to an archive RPC
pnpm install && pnpm fork:up         # about 6 minutes (357 s in #266); record the terminal
cd contracts && pnpm demo:fork       # a second demo stack that bids for its seat (fork:up skips the bid)
# paste the printed export block (DEMO_HOOK, DEMO_BASKET, DEMO_SWAP_ROUTER, ...) into this shell
```

### Shot list

The scenes assert their own equalities, so a run that reaches its last line proved what the screen shows. Exact values depend on the fork day: earlier runs printed grade D and a 1004-pip fee ([#182](https://github.com/sebastianlujan/STAAR/pull/182), [#315](https://github.com/sebastianlujan/STAAR/pull/315)).

| # | Time | Run | Show on screen |
|---|---|---|---|
| 1 | 0:00 | Title card | The one sentence and the live fork URL |
| 2 | 0:10 | Browser: the grade card on the live fork | Grade, notch and fee, freeze reasons, allocation against risk; then `/config.json` (chain id 466399) and one faucet grant |
| 3 | 0:30 | The recorded `pnpm fork:up` output, sped up | `--- demo`: `grade D (notch 10) ... fee 1004 pips` and `swap 0.01 TECH: fee charged / expected`. `--- smoke`: `swap USDG->BASKET: in / quote / out` with quote = out, `LP fee: paid / expected at feeByNotch`, `smoke: every flow passed`. The summary: chain 466399 and the server checks |
| 4 | 1:05 | The end of `pnpm demo:fork` | `bid: rent floor max(minRent(notch), lvrRent)` and the export block |
| 5 | 1:15 | `pnpm demo:seat` | `settle: manager / term end`; `seated swap: grade fee earned as claims / expected`, both equal; say "LP fee 0" over it (the scene asserts LP fee growth did not move); `claimFees: claims burned and paid to the manager as USDG` |
| 6 | 1:45 | `pnpm demo:rent` | `drip 12h into the term: rent held / paid out`, about half the rent donated to in-range LPs (asserted within 1%) |
| 7 | 2:05 | `pnpm demo:freeze` | `riskOf: notch 10, frozen by sampling lag`; `swap reverted: WrappedError(hook, beforeSwap, StarrHook_Frozen(), HookCallFailed())`; `liquidity removed while frozen` |
| 8 | 2:35 | Browser: the README judging map | Repository link; "no admin key, no proxy" |

`demo:freeze` runs on a fresh fork since [#315](https://github.com/sebastianlujan/STAAR/pull/315) fixed its range helper for stale feeds. The same behavior is covered by the hook tests on a real PoolManager, which show the frozen swap revert and the LP exit:

```sh
cd contracts && pnpm build:v4
forge test --match-contract UnitStarrHookPoolManager --match-test 'Frozen|Stale' -vvv
```

For shots 5 and 6 through the real UniversalRouter instead of the v4-core test router, a private `SMOKE_FULL=true pnpm fork:up` prints `--- seated` and `--- rent` ([ops/fork/README.md](../ops/fork/README.md), Smoke run).

## Judging map

| Criterion | Files and tests | PRs |
|---|---|---|
| Originality: one grade prices fee and rent | [ADR 0008](adr/0008-seat-auction-rent.md), [ADR 0014](adr/0014-lvr-priced-seat-floor.md), [README prior art](../README.md#prior-art) | #104, #255 |
| Uniswap v4 hook | [StarrHook.sol](../contracts/src/contracts/StarrHook.sol): dynamic fee override, `afterSwapReturnDelta` claims, flags `0x2AC4` ([ADR 0007](adr/0007-hook-fee-policy.md)); tests on a real PoolManager: [StarrHookPoolManager.t.sol](../contracts/test/unit/hook/StarrHookPoolManager.t.sol), [StarrSeatAuctionPoolManager.t.sol](../contracts/test/unit/seat/StarrSeatAuctionPoolManager.t.sol) | #104, #179, #180 |
| Fee rights and rent | [StarrHookAccrual.t.sol](../contracts/test/unit/hook/StarrHookAccrual.t.sol): JIT positions and the seat holder capture no rent accrued before them, rent splits by liquidity-time | #280, #283, #287, #291 |
| Invariants and fuzzing | `invariant_Accounting` over two baskets; vault fuzz, 10,000 runs in CI. Mutation checks fail the suites for fee rights (#104), the vault (#102) and keeper tips ([#190](https://github.com/sebastianlujan/STAAR/pull/190)) | #102, #181, #287 |
| Architecture | Immutable singletons keyed by basket and a token-only factory ([ADR 0010](adr/0010-modular-singletons.md)), versioned rebalancing ([ADR 0011](adr/0011-rebalancing-by-versions.md)) | [#108](https://github.com/sebastianlujan/STAAR/pull/108), #174 to #181, [#182](https://github.com/sebastianlujan/STAAR/pull/182) |
| Security | [SECURITY.md](../SECURITY.md), `test_Deploy_LeavesNoWorkingAdmin`, review #93 | #215, #280 to #291 |
| Real data | [sim/README.md](../sim/README.md) (113 grid days), [Replay.t.sol](../contracts/test/integration/Replay.t.sol) (asserts at least 100 sampled days), 34 registered assets | #139, #266 |
| Working demo | [ops/fork/README.md](../ops/fork/README.md), [Smoke.s.sol](../contracts/script/Smoke.s.sol), [Demo.s.sol](../contracts/script/Demo.s.sol), [Keeper.s.sol](../contracts/script/Keeper.s.sol) | #182, [#193](https://github.com/sebastianlujan/STAAR/pull/193), #197, #200 |
| Gas | [UnitGasSnapshot.json](../contracts/snapshots/UnitGasSnapshot.json): `beforeSwap` 23,630; unseated swap 172,367; seated swap 262,751 on a term's first payout, 153,988 later in the same block | #174, #283 |
| Partner integrations | Uniswap v4, Chainlink Data Feeds, Robinhood Chain ([README](../README.md#partner-integrations)) | #182, #266 |

## Honest limits

- **Fork, not mainnet.** Nothing is deployed on 4663 yet. `pnpm deploy:live` is in open PR #347 and waits for the maintainer and a funded deployer. The fork URL is temporary and rebuilt each weekday.
- **Unaudited.** The reviews are AI-assisted, and none is a professional audit ([SECURITY.md](../SECURITY.md), Reviews).
- **Calibrated, not proven in a live pool.** The deployed fees and floors come from an LVR model that assumes daily volume of 10% of depth and a 100,000 USD/day reference pool. A pool far from those misprices both ([sim/README.md](../sim/README.md), Assumptions). The oracle's λ and hysteresis are defaults, not calibrated ([risk-oracle.md](risk-oracle.md)). The README's replay table shows the old placeholder fees (500 + 500 × notch pips), and the app's Short panel is illustrative.
- **A keeper is needed.** Someone must sample each weekday and drip every basket, about hourly (`pnpm keeper`, [infra/keeper](../infra/keeper/README.md)). Without one, grades go stale and pools fail closed: swaps and bids halt, LP exits still work.
- **Roadmap.** Short on baskets by composition ([#111](https://github.com/sebastianlujan/STAAR/issues/111)), the seat's fee claims packaged as a fee ETF ([#100](https://github.com/sebastianlujan/STAAR/issues/100)), a migration zap ([ADR 0011](adr/0011-rebalancing-by-versions.md)) and the distance-to-default notch, which unlocks the 4 notches that are unreachable today ([README](../README.md#how-it-works)).

# STARR

Risk-priced liquidity for tokenized-stock baskets on Robinhood Chain.

Basket apps sell the story. STARR prices the risk: one onchain risk grade sets the swap fee of a Uniswap v4 pool and the rent floor for the pool's manager seat, with no owner after deploy.

## How it works

- **StarrRiskOracle** samples Chainlink stock feeds once per weekday on a fixed grid, keeps EWMA variance and beta against the market, and grades the basket on a 12-notch scale from A+ to D- (PRIIPs-style volatility bands). Eight notches are reachable today (1, 2, 4, 5, 7, 8, 10, 11): the −1 step that would reach 0, 3, 6 and 9 waits for the distance-to-default term.
- **StarrHook** (Uniswap v4), one hook for every basket pool, charges each swap the fee of the basket's current notch, paid to LPs or, during a seat term, to the seat holder, and halts swaps while the grade is frozen. LP exits are never hooked.
- **StarrSeatAuction**, one contract keyed by basket, sells each basket pool's fee rights for a 1-day term: the seat holder earns the whole grade fee and LPs earn the rent instead. The rent floor rises with the notch, rent drips to in-range LPs, and with no seat holder LPs earn the fee directly.

## Judging map

| Criterion | Evidence |
|---|---|
| Working hook on a real v4 PoolManager | [StarrHookPoolManager.t.sol](contracts/test/unit/hook/StarrHookPoolManager.t.sol), [StarrSeatAuctionPoolManager.t.sol](contracts/test/unit/seat/StarrSeatAuctionPoolManager.t.sol) |
| Mainnet fork end to end | [Demo on a mainnet fork](#demo-on-a-mainnet-fork), [integration tests](contracts/test/integration) |
| Real-data replay | [Real-data replay](#real-data-replay), [Replay.t.sol](contracts/test/integration/Replay.t.sol) |
| Security review findings and fixes | A stale grade kept swaps open: fixed in [#65](https://github.com/sebastianlujan/STAAR/pull/65). Drip JIT capture: fixed in [#209](https://github.com/sebastianlujan/STAAR/issues/209). `initialize` front-running: documented under [Known limits](#known-limits) |
| No owner after deploy | [Deploy.t.sol](contracts/test/unit/Deploy.t.sol) `test_Deploy_LeavesNoWorkingAdmin`, [Registry.t.sol](contracts/test/unit/oracle/Registry.t.sol), admin-selector tests in [StarrHook.t.sol](contracts/test/unit/hook/StarrHook.t.sol) and [StarrSeatAuction.t.sol](contracts/test/unit/seat/StarrSeatAuction.t.sol) |
| Tests and CI | [ci.yml](.github/workflows/ci.yml): unit tests, fmt, solhint, web tests, at most 400 changed lines per commit |

## Status

| Piece | State | Evidence |
|---|---|---|
| Fee hook: fee by notch, freeze halts swaps | Built, tested against a real v4 PoolManager | [StarrHook.sol](contracts/src/contracts/StarrHook.sol), [hook tests](contracts/test/unit/hook) |
| Oracle asset registry, locked after deploy | Built, tested | [Registry.t.sol](contracts/test/unit/oracle/Registry.t.sol), [Deploy.t.sol](contracts/test/unit/Deploy.t.sol) |
| Weekday grid sampling with verified round hints | Built, tested | [Sample.t.sol](contracts/test/unit/oracle/Sample.t.sol) |
| EWMA variance, beta and idiosyncratic risk | Built, tested | [Moments.t.sol](contracts/test/unit/oracle/Moments.t.sol) |
| Robinhood Chain preflight: real SPY/USDG v4 pool, feed history | Fork-tested | [Preflight.t.sol](contracts/test/integration/Preflight.t.sol) |
| Basket grade and `riskOf` | Built, tested | [Grade.t.sol](contracts/test/unit/oracle/Grade.t.sol) |
| Hysteresis and frozen flags | Built, tested | [Hysteresis.t.sol](contracts/test/unit/oracle/Hysteresis.t.sol), [Frozen.t.sol](contracts/test/unit/oracle/Frozen.t.sol) |
| Stale-grade freeze: `riskOf` reads frozen 25h after the last poke (73h Sat to Mon) | Built, tested | [Frozen.t.sol](contracts/test/unit/oracle/Frozen.t.sol), [#65](https://github.com/sebastianlujan/STAAR/pull/65) |
| Deploy script for Robinhood Chain (4663) | Built, dry-run on 4663; live broadcast pending | [Deploy.sol](contracts/script/Deploy.sol), [Live.s.sol](contracts/script/Live.s.sol), [runbook](docs/live.md) |
| End to end on a Robinhood Chain fork: deploy, seed real feeds, swap at the grade's fee, seat auction, 106-day replay | Fork-tested | [integration tests](contracts/test/integration), [Demo.s.sol](contracts/script/Demo.s.sol) |
| Grade card page: grade, allocation against risk, fees, freeze reasons | Built, checked against a demo fork | [web/grade-card](web/grade-card) |
| Seat auction: bids at the grade's rent floor, settle, pulled refunds | Built, tested | [StarrSeatAuction.t.sol](contracts/test/unit/seat/StarrSeatAuction.t.sol), [#59](https://github.com/sebastianlujan/STAAR/pull/59), [#60](https://github.com/sebastianlujan/STAAR/pull/60) |
| `manager(basket)`, `claimFees` and rent drip | Built, tested against a real v4 PoolManager | [StarrSeatAuctionPoolManager.t.sol](contracts/test/unit/seat/StarrSeatAuctionPoolManager.t.sol), [#62](https://github.com/sebastianlujan/STAAR/pull/62) |
| Seated fee: the whole grade fee through `afterSwapReturnDelta`, paid as ERC-6909 claims | Built, tested against a real v4 PoolManager, fuzzed | [StarrHookPoolManager.t.sol](contracts/test/unit/hook/StarrHookPoolManager.t.sol), [#63](https://github.com/sebastianlujan/STAAR/pull/63) |

## Seat auction rules

- **Fee rights.** During a term the LP fee is zero and the manager earns the grade fee, `feeByNotch(notch)` of the swap's unspecified currency, as ERC-6909 claims; nobody sets a rate. The manager withdraws them with `claimFees(currency, amount)` after `PoolManager.setOperator(seat, true)`. With no seat holder, LPs earn the grade fee as the LP fee.
- **Auction.** The first bid opens a 15-minute auction. A bid must reach `max(minRent(notch), lvrRent)`, with the notch read at that bid and `lvrRent`, the pool's loss-versus-rebalancing for one term, priced when the auction opens ([ADR 0014](docs/adr/0014-lvr-priced-seat-floor.md)), and beat the high bid by 5%. A bid in the last 5 minutes moves the end to 5 minutes after it. Bids revert while the grade is frozen or a term is active; outbid amounts are pulled with `withdrawRefund()`.
- **Term.** After bidding ends, anyone can call `settle(basket)` during a one-hour activation window with a healthy grade. At or after expiry that same call credits the winning bid for withdrawal, even if the oracle is unavailable. A seated winner holds the seat for 1 day and bears any subsequent trading freeze. The rent vests linearly over the term; `drip(basket)`, callable by anyone, donates the vested part to in-range LPs, and undonated rent carries over.
- **Floors.** `minRent` runs from 10 USDG per term at notches 0 to 3 to 150 USDG at notch 11 (`10e6` to `150e6` units), calibrated by the [LVR study](sim/README.md) and read from `sim/out/params.json` (`auction.minRent`). Rent is paid in USDG, assumed to be a plain ERC20: no transfer fee, no rebasing, no blocklist on the auction.

## Run it

```sh
pnpm install
cd contracts
pnpm build:v4   # compiles the v4 PoolManager the hook tests run against
pnpm test:unit
```

The demo pool trades the STARR Tech Basket token (one QQQ, one NVDA and one TSLA per share) against USDG. Its fee follows that basket's own grade, measured against SPY.

Dry-run the full deploy on a fork of Robinhood Chain at the latest block (no broadcast):

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm deploy:fork
```

Fork tests run at the latest block. The public RPC serves state only for roughly the last 10 minutes, so each fork run must finish inside that window (the replay seeds 150 days of real feed history); an error such as "historical state is not available" mid-run means the window expired. `FORK_BLOCK` pins a block when you have an archive RPC:

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm test:integration
FORK_BLOCK=127161593 ROBINHOOD_RPC=<archive rpc> pnpm test:integration
```

## Demo on a mainnet fork

The whole flow runs on a local anvil fork of Robinhood Chain mainnet: deploy, seed the real Chainlink feeds, grade the basket, add liquidity, swap at the grade's fee, auction the manager seat and drip its rent to the LPs. No real funds or keys are used: anvil's unlocked test account sends every transaction, and its SPY and USDG balances are written into the fork's storage.

Terminal 1 starts the fork, terminal 2 runs the demo:

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm anvil:fork
```

```sh
cd contracts
pnpm demo:fork
```

The demo prints the applied grade, basket volatility, beta and fee, and the fee the swap charged (checked against `feeByNotch(notch)`). No manager is seated yet, so the LPs earn the whole fee, and the demo then bids the rent floor for the grade's notch. Last comes an `export` block with the oracle, basket, hook, seat, pool id and router addresses. Paste that block in terminal 2, then run the remaining scenes in order:

```sh
pnpm demo:seat
pnpm demo:rent
pnpm demo:freeze
```

- `demo:seat` moves anvil's clock 15 minutes ahead and settles the auction. The bidder becomes the manager, a swap pays it exactly `abs(unspecified delta) × feeByNotch(notch) / 1e6` as claims with no LP fee, and `claimFees` pays the claims out in USDG.
- `demo:rent` moves the clock 12 hours ahead, half the term, and `drip()` pays out the rent accrued since the seated swap, about half of it: the LPs get it as a donation, less the caller's keeper tip.
- `demo:freeze` moves the clock 5 days ahead, so sampling falls more than one ready day behind, and pokes the basket: `riskOf` reads frozen, a swap reverts with `StarrHook_Frozen`, and the liquidity is still removed.

Forge broadcasts a script's transactions after the script ends, so each scene moves the clock once, before its first transaction. The public RPC serves state only for roughly the last 10 minutes and anvil fetches it lazily, so run all four commands within 10 minutes of starting anvil, or restart anvil. The demo takes about 4 minutes, almost all of it seeding 60 calendar days of feed history; `DEMO_SEED_DAYS` changes the window.

### Grade card

A static page that reads the grade, allocation, risk, fees and freeze reasons from the hook over JSON-RPC. No wallet, no dependencies. With the demo fork running, from the repository root:

```sh
python3 -m http.server -d web/grade-card 8080
```

Open `http://localhost:8080/?rpc=http://127.0.0.1:8545`. Query parameters: `rpc`, the JSON-RPC endpoint (default `http://127.0.0.1:8545`), and `hook`, the StarrHook address (default `0xD8fB6C63EDCe80F5183B7B54c49ba7c7BB2e20C4`, the demo hook on a fresh fork). The oracle, basket and tokens are read from the hook.

`pnpm test:web` runs the page's unit tests.

## Real-data replay

`IntegrationReplay` feeds 106 trading days of real Chainlink history (Jul 6 to Nov 30, 2026) through the deployed oracle on a fork and pokes the basket after each day. Grades are reported on the 0 (A+) to 11 (D-) scale.

| Period | Basket volatility | Applied grade | LP fee |
|---|---|---|---|
| Jul 6 to Aug 21 | 19% to 34% | C- to D- (fewer than 30 samples adds one notch) | 0.45% to 0.60% |
| Aug 24 to Nov 4 | 20% to 26% | C (notch 7) | 0.40% |
| Nov 5 to Nov 30 | 31% to 46% | D (notch 10) | 0.55% |

A worse grade applies at once; a better one waits out the 5-day hysteresis. The fees above are the old placeholders (500 + 500 × notch pips); the [LVR study](sim/README.md) now sets them through `sim/out/params.json`, 0.031% at C and 0.10% at D. Reproduce it (about 7 minutes on the public RPC):

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com forge test --match-contract IntegrationReplay -vv
```

## Known limits

- Fees (0.01% to 0.15%) and `minRent` (10 to 150 USDG per day) come from an [LVR model](sim/README.md) that assumes a daily volume of 10% of the pool's depth and a 100,000 USD/day reference volume; a pool far from those misprices both.
- Rent accrues continuously: before every swap, add and removal the hook pays the rent accrued so far to the liquidity in range, so a just-in-time LP earns none of the rent accrued before it joined. In an idle pool the rent waits for a `drip()`, which anyone can call: it pays out the idle time and tips the caller for the time since the last payout, at most one hour's tip. Rent that vests with no liquidity in range joins a carry that later in-range liquidity earns over time.
- `initialize` can be front-run before the pool is live: the hook checks the pool key, not the sender, so someone else can set the starting price. Low impact, since the pool holds no liquidity yet.
- A stopped market feed freezes the basket, like a stale leg feed (25h, 73h Saturday to Monday).
- A keeper must sample each weekday and drip every basket, which pokes its grade. Without one the grade goes stale and the pool fails closed: swaps and bids halt, LP exits still work. `pnpm keeper` in `contracts/` (`Keeper.s.sol`) does both in one forge run, for the fork or manual runs; the [keeper service](infra/keeper/README.md) also mirrors mainnet feeds onto the Robinhood testnet (46630) and runs on a best-effort 15-minute cron.
- The manager earns ERC-6909 claims, not tokens, and redeems them through its own `unlock` (burn, then take); no redeem helper ships.

## Read more

- [Architecture](docs/architecture.md)
- [Risk oracle: formulas, units, errors](docs/risk-oracle.md)
- [Frontend integration contract](docs/frontend.md)
- [Product: users, flows and IA](docs/product/flows.md)
- [Robinhood Chain mainnet deploy](docs/live.md)
- [Robinhood Chain testnet deploy](docs/testnet.md)
- [Architecture decision records](docs/adr/README.md)
- [Pitch and demo video script](docs/pitch.md)

## Partner integrations

| Partner | What STARR uses | Where |
|---|---|---|
| Uniswap v4 | A hook on the PoolManager: dynamic LP fee per grade in `beforeSwap`, the seated manager's cut in `afterSwap` paid as ERC-6909 claims, pool creation gated in `beforeInitialize` | [StarrHook.sol:125](contracts/src/contracts/StarrHook.sol#L125) (permissions), [:136](contracts/src/contracts/StarrHook.sol#L136), [:160](contracts/src/contracts/StarrHook.sol#L160), [:186](contracts/src/contracts/StarrHook.sol#L186); seat settlement through `unlock` in [StarrSeatAuction.sol:246](contracts/src/contracts/StarrSeatAuction.sol#L246) |
| Chainlink Data Feeds | Every grade input: daily samples from verified round hints, staleness and freeze checks, NAV | [StarrRiskOracle.sol:143](contracts/src/contracts/StarrRiskOracle.sol#L143) (`sample`), [:385](contracts/src/contracts/StarrRiskOracle.sol#L385) (`getRoundData`), [:438](contracts/src/contracts/StarrRiskOracle.sol#L438) (staleness), [NavLib.sol:30](contracts/src/libraries/NavLib.sol#L30) |
| Robinhood Chain | Deploy target: its v4 PoolManager, USDG as quote, its stock tokens as basket legs (their `paused`/`oraclePaused` flags freeze the grade) | [Deploy.sol:88-106](contracts/script/Deploy.sol#L88-L106), [StarrRiskOracle.sol:447](contracts/src/contracts/StarrRiskOracle.sol#L447) |
| Ondo Global Markets | Tokenized-stock Chainlink feeds (SPYon, QQQon, TSLAon, MSTRon) in the keeper's feed catalog, read and mirrored only; no Ondo token is a basket leg yet | [infra/keeper/src/infrastructure/feeds.ts:14](infra/keeper/src/infrastructure/feeds.ts#L14) |

## Prior art

| Project | What it does | What STARR changes |
|---|---|---|
| Arbiter (UHI3) | Manager rent donated to in-range LPs, floor set by duration | The floor is set by the risk grade |
| Bunni v2 | Rent floor = LP supply × a fixed multiplier | The floor follows the grade |
| BidDog | A `MIN_RENT` hook point that defaults to 0 | `MIN_RENT` is filled by the grade |
| Veritas (UHI8) | One score drives two mechanisms | The score is a verifiable onchain volatility grade |
| Sage | An external rating sets the fee | The rating is computed onchain from Chainlink feeds |

## Credits

Built during the hookathon on top of these open-source projects:

- [OpenZeppelin uniswap-hooks](https://github.com/OpenZeppelin/uniswap-hooks): `BaseHook`, the base of `StarrHook`.
- [Uniswap v4-core](https://github.com/Uniswap/v4-core) and [v4-periphery](https://github.com/Uniswap/v4-periphery): pool types and libraries, `SafeCallback` for the seat auction, the quoter and router in the smoke run.
- [Uniswap v4-hooks-public](https://github.com/Uniswap/v4-hooks-public): `HookMiner`, which mines the hook address in `Deploy.sol`.
- [Solady](https://github.com/Vectorized/solady): `ERC20`, `FixedPointMathLib`, `SafeCastLib`, `LibString`, `ReentrancyGuardTransient`.
- [Foundry / forge-std](https://github.com/foundry-rs/forge-std) and [solmate](https://github.com/transmissions11/solmate) (test utilities).
- [viem](https://viem.sh) and [zod](https://zod.dev) in the keeper.
- The [LVR study](sim/README.md) that sets fees and rent floors uses the closed form of Milionis, Moallemi, Roughgarden and Zhang, "Automated Market Making and Loss-Versus-Rebalancing" (2022).

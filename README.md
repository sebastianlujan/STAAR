# STARR

Risk-priced liquidity for tokenized-stock baskets on Robinhood Chain.

Basket apps sell the story. STARR prices the risk: one onchain risk grade sets the swap fee of a Uniswap v4 pool and the rent floor for the pool's manager seat, with no owner after deploy.

## How it works

- **StarrRiskOracle** samples Chainlink stock feeds once per weekday on a fixed grid, keeps EWMA variance and beta against the market, and grades the basket from A+ to D- (12 notches, PRIIPs-style volatility bands).
- **StarrHook** (Uniswap v4) charges each swap the LP fee of the current notch and halts swaps while the grade is frozen. LP exits are never hooked.
- **Seat auction** (designed): managers bid rent for the pool's manager seat. The rent floor rises with the notch, rent drips to in-range LPs, and with no seat holder the capped manager fee goes to LPs too.

## Status

| Piece | State | Evidence |
|---|---|---|
| Fee hook: fee by notch, freeze halts swaps | Built, tested against a real v4 PoolManager | [StarrHook.sol](contracts/src/contracts/StarrHook.sol), [hook tests](contracts/test/unit/hook) |
| Oracle asset registry, locked after deploy | Built, tested | [Registry.t.sol](contracts/test/unit/oracle/Registry.t.sol) |
| Weekday grid sampling with verified round hints | Built, tested | [Sample.t.sol](contracts/test/unit/oracle/Sample.t.sol) |
| EWMA variance, beta and idiosyncratic risk | Built, tested | [Moments.t.sol](contracts/test/unit/oracle/Moments.t.sol) |
| Robinhood Chain preflight: real SPY/USDG v4 pool, feed history | Fork-tested | [Preflight.t.sol](contracts/test/integration/Preflight.t.sol) |
| Basket grade and `riskOf` | Built, tested | [Grade.t.sol](contracts/test/unit/oracle/Grade.t.sol) |
| Hysteresis and frozen flags | Built, tested | [Hysteresis.t.sol](contracts/test/unit/oracle/Hysteresis.t.sol), [Frozen.t.sol](contracts/test/unit/oracle/Frozen.t.sol) |
| Deploy script for Robinhood Chain (4663) | Built, dry-run on a fork; live deploy pending | [Deploy.sol](contracts/script/Deploy.sol) |
| End to end on a Robinhood Chain fork: deploy, seed real feeds, swap at the grade's fee, 106-day replay | Fork-tested | [integration tests](contracts/test/integration) |
| Grade card page: grade, allocation against risk, fees, freeze reasons | Built, checked against a demo fork | [web/grade-card](web/grade-card) |
| Manager fee, seat auction, rent drip | Designed | [ADR 0007](docs/adr/0007-hook-fee-policy.md), [ADR 0008](docs/adr/0008-seat-auction-rent.md) |

## Run it

```sh
pnpm install
cd contracts
pnpm build:v4   # compiles the v4 PoolManager the hook tests run against
pnpm test:unit
```

The live pool is SPY/USDG. Its fee follows the grade of a QQQ, NVDA and TSLA basket measured against SPY.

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

The whole flow runs on a local anvil fork of Robinhood Chain mainnet: deploy, seed the real Chainlink feeds, grade the basket, add liquidity and swap at the grade's fee. No real funds or keys are used: anvil's unlocked test account sends every transaction, and its SPY and USDG balances are written into the fork's storage.

Terminal 1 starts the fork, terminal 2 runs the demo:

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com pnpm anvil:fork
```

```sh
cd contracts
pnpm demo:fork
```

The demo prints the applied grade, basket volatility, beta and fee, the fee the swap charged (checked against `feeByNotch(notch)`), and an `export` block with the oracle, basket, hook, pool id and router addresses. Paste that block in terminal 2, then run the freeze scene:

```sh
pnpm demo:freeze
```

It moves anvil's clock 5 days ahead, so sampling falls more than one ready day behind, and pokes the basket: `riskOf` reads frozen, a swap reverts with `StarrHook_Frozen`, and the liquidity is still removed.

The public RPC serves state only for roughly the last 10 minutes and anvil fetches it lazily, so run both commands within 10 minutes of starting anvil, or restart anvil. The demo takes about 4 minutes, almost all of it seeding 60 calendar days of feed history; `DEMO_SEED_DAYS` changes the window.

### Grade card

A static page that reads the grade, allocation, risk, fees and freeze reasons from the hook over JSON-RPC. No wallet, no dependencies. With the demo fork running, from the repository root:

```sh
python3 -m http.server -d web/grade-card 8080
```

Open `http://localhost:8080/?rpc=http://127.0.0.1:8545`. Query parameters: `rpc`, the JSON-RPC endpoint (default `http://127.0.0.1:8545`), and `hook`, the StarrHook address (default `0xa2b0B808f10a49b98dAf4BF210AC3949043d6080`, the demo hook on a fresh fork). The oracle, basket and tokens are read from the hook.

`pnpm test:web` runs the page's unit tests.

## Real-data replay

`IntegrationReplay` feeds 106 trading days of real Chainlink history (Jul 6 to Nov 30, 2026) through the deployed oracle on a fork and pokes the basket after each day. Grades run from notch 0 (A+) to 11 (D-).

| Period | Basket volatility | Applied grade | LP fee |
|---|---|---|---|
| Jul 6 to Aug 21 | 19% to 34% | C- to D- (fewer than 30 samples adds one notch) | 0.45% to 0.60% |
| Aug 24 to Nov 4 | 20% to 26% | C (notch 7) | 0.40% |
| Nov 5 to Nov 30 | 31% to 46% | D (notch 10) | 0.55% |

A worse grade applies at once; a better one waits out the 5-day hysteresis. Fees are placeholders (500 + 500 × notch pips) until the LVR study calibrates them. Reproduce it (about 7 minutes on the public RPC):

```sh
cd contracts
ROBINHOOD_RPC=https://rpc.mainnet.chain.robinhood.com forge test --match-contract IntegrationReplay -vv
```

## Read more

- [Architecture](docs/architecture.md)
- [Risk oracle: formulas, units, errors](docs/risk-oracle.md)
- [Architecture decision records](docs/adr/README.md)

## Prior art

| Project | What it does | What STARR changes |
|---|---|---|
| Arbiter (UHI3) | Manager rent donated to in-range LPs, floor set by duration | The floor is set by the risk grade |
| Bunni v2 | Rent floor = LP supply × a fixed multiplier | The floor follows the grade |
| BidDog | A `MIN_RENT` hook point that defaults to 0 | `MIN_RENT` is filled by the grade |
| Veritas (UHI8) | One score drives two mechanisms | The score is a verifiable onchain volatility grade |
| Sage | An external rating sets the fee | The rating is computed onchain from Chainlink feeds |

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

Fork tests pin block 127161593, so they need an RPC that serves historical state; the public RPC keeps only recent state:

```sh
cd contracts
ROBINHOOD_RPC=<archive rpc> pnpm test:integration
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

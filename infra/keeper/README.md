# STARR keeper

Keeps a STARR deployment on Robinhood Chain testnet (46630) alive. Every tick it:

1. **Mirrors** real Chainlink rounds from Robinhood Chain mainnet (4663) and Ethereum mainnet (1) into `MirrorAggregator` contracts on 46630, keeping the round ids.
2. **Samples** every ready weekday with verified round hints (`StarrRiskOracle.sample`).
3. **Settles** every basket's ended seat auction that has a bidder (`StarrSeatAuction.settle(basket)`).
4. **Drips** every factory basket (`StarrSeatAuction.drip(basket)`), which pokes its grade and donates any vested rent, less the caller's tip.

The baskets, the oracle and the seat auction are read from the hook (`REGISTRY`, `RISK_READER`, `SEATS`), so a new basket needs no config change.

`contracts/script/Keeper.s.sol` (`pnpm keeper` in `contracts/`) runs the same sample-and-drip duties as one forge broadcast, for the demo fork and manual runs. This service adds what a forge run cannot do cleanly: it mirrors mainnet feeds onto the testnet, plans duties, isolates per-duty failures, dry-runs, and runs on a schedule. Why: [ADR 0012](../../docs/adr/0012-keeper-infrastructure.md).

## Architecture

Dependencies point inward, as in [ADR 0005](../../docs/adr/0005-web-clean-architecture.md).

```
interface/cli/main.ts        composition root: env + deployment -> adapters -> use cases
        |
infrastructure/              viem adapters, chains, ABIs, feed catalog, zod config
        |  implements
application/ports/           FeedSource, FeedMirror, RiskOracle, BasketFactory, SeatAuction, Clock, Logger
application/use-cases/       MirrorFeeds, SampleReadyDays, SettleAuctions, DripRent, RunTick, CheckFeeds
        |  uses
domain/                      calendar, round ids, hint finder, duty planner (no viem)
```

`--dry-run` swaps the transaction sender for one that only logs, so every read and plan runs against the chain and nothing is sent.

## Run

```sh
pnpm install
pnpm --filter @starr/keeper check-feeds            # read-only: latest round and age of every catalog feed
pnpm --filter @starr/keeper tick --dry-run         # plan and log a full tick, send nothing
pnpm --filter @starr/keeper tick                   # mirror, sample, settle, drip
pnpm --filter @starr/keeper mirror                 # mirror only
pnpm --filter @starr/keeper test
```

Copy `deployments/46630.example.json` to `deployments/46630.json` and fill in the hook, the market feed and the mirrors (checksummed). `marketFeed` is required because the oracle keeps its market feed internal. Every mirror listed there is also read as a mirror when sampling, so the hint search starts at its first mirrored round.

| Variable | Default | Purpose |
|---|---|---|
| `KEEPER_PRIVATE_KEY` | none | Sender key; must be the mirrors' writer. Required unless `--dry-run`. Never logged |
| `KEEPER_DEPLOYMENT` | `deployments/46630.json` | Deployment file, relative to this package |
| `KEEPER_SEED_DAYS` | 150 | Days a new mirror backfills |
| `KEEPER_BATCH_SIZE` | 100 | Rounds per `setRounds` transaction |
| `KEEPER_MAX_DAYS` | 300 | Most days sampled in one tick |
| `ROBINHOOD_RPC_URL`, `ETHEREUM_RPC_URL`, `ROBINHOOD_TESTNET_RPC_URL` | viem's public RPCs | RPC overrides |

The [Keeper workflow](../../.github/workflows/keeper.yml) runs `tick` every 15 minutes when the repository variable `KEEPER_ENABLED` is `true`, with `KEEPER_DEPLOYMENT` as a variable and the key and RPC URLs as secrets.

## Feed catalog

From Chainlink's reference data: 8 decimals, 86400 s heartbeat, `us_equities_24/5` market hours. Keys are `provider:symbol`.

| Key | Chain | Address |
|---|---|---|
| `robinhood:SPY` (market factor) | 4663 | `0x319724394D3A0e3669269846abE664Cd621f9f6A` |
| `robinhood:QQQ` | 4663 | `0x80901d846d5D7B030F26B480776EE3b29374C2ae` |
| `robinhood:NVDA` | 4663 | `0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15` |
| `robinhood:TSLA` | 4663 | `0x4A1166a659A55625345e9515b32adECea5547C38` |
| `robinhood:AAPL` | 4663 | `0x6B22A786bAa607d76728168703a39Ea9C99f2cD0` |
| `robinhood:MSFT` | 4663 | `0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E` |
| `robinhood:AMZN` | 4663 | `0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C` |
| `robinhood:META` | 4663 | `0x7C38C00C30BEe9378381E7B6135d7283356D71b1` |
| `robinhood:GOOGL` | 4663 | `0xF6f373a037c30F0e5010d854385cA89185AE638b` |
| `ondo:SPYon` | 1 | `0x6EcC1b902dB35eAFE95332443802774Fd1D72576` |
| `ondo:QQQon` | 1 | `0xE5DF423251c67D85B2D70787Af76069d96BC4D4C` |
| `ondo:TSLAon` | 1 | `0x737401E0D1299D8A85b653Fd52823501f4FE0be0` |
| `ondo:MSTRon` | 1 | `0x67ffC76c61BdF55655ACca9A8BE7af6365d433ef` |

Ondo API feeds report total return (price times the sValue multiplier), not the plain price.

## Limits

- Mirrored feeds are mocks onchain: the data is real, but one key writes it. Testnet only.
- A new mirror holds only its backfill window, so grid days before its first round sample as "no round yet".
- Real feeds can overlap at a phase change (SPYon's phase 2 starts before phase 1's last update); the mirror accepts that and the hint finder hops phases like `RoundHints.sol`.
- Every tick drips every basket, like `Keeper.s.sol`: `drip` is the only poke, never reverts with nothing due, and the contracts expose no last-poke time or remaining rent to skip one. Its tip scales with the time since the last paying drip, so a 15-minute tick earns no more per hour than an hourly one.
- GitHub Actions cron is best-effort: runs can be late or skipped. The oracle tolerates one pending day, and the next tick samples every missed day.

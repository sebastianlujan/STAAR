# ADR-0012: A standalone TypeScript keeper with mirrored feeds on the testnet

**Status:** Accepted · **Date:** 2026-12-02 · **Deciders:** project maintainer

## Context

Nothing maintains a live STARR deployment. `sample` must run once per weekday after 21:05 UTC with verified round hints ([ADR 0003](0003-verified-hint-sampling.md)), `poke` must refresh each basket's grade within 25 hours (73 hours over a weekend), an ended seat auction must be settled, and the escrowed rent only reaches LPs through `drip` ([ADR 0008](0008-seat-auction-rent.md)), which also pokes the basket's grade. `contracts/script/Keeper.s.sol` (#193) samples and drips every factory basket in one forge broadcast, for the demo fork and manual runs. Without a keeper the grade freezes within about a day and the pool fails closed. Nothing runs it on a schedule against the public testnet.

The public deployment targets Robinhood Chain testnet (46630). It has the Uniswap v4 PoolManager but no Chainlink feeds, so the oracle has nothing real to read. The real feeds live on Robinhood Chain mainnet (4663) and, for Ondo Global Markets tokens, on Ethereum mainnet (1). Chainlink Automation does not support Robinhood Chain.

## Decision

- **A standalone TypeScript service in `infra/keeper/`**, the "standalone service if the keeper needs a shared long-running process" that [ADR 0005](0005-web-clean-architecture.md) foresaw. It keeps that ADR's layers: a pure `domain` (calendar, round ids, the hint finder ported from `RoundHints.sol`, the duty planner), `application` ports and use cases tested with in-memory fakes, viem adapters in `infrastructure`, and a manual composition root in `interface/cli`. Dependencies are viem and zod only; Node 24 runs the TypeScript directly.
- **Mirrored feeds on the testnet.** `MirrorAggregator` (in `contracts/src/contracts/testnet/`) serves a mainnet feed's rounds with the same round ids through the `AggregatorV3` reads the oracle uses, and only one writer key can append rounds. Onchain the mirrors are mocks; their data is real mainnet data. The keeper backfills the last 150 days on the first run and then copies every new round, across phases.
- **Ondo feeds as data sources only.** The Ondo API feeds on Ethereum report total return (price times the sValue multiplier). Ondo tokens expose different onchain state (their pause flags and `uiMultiplier`) from the Robinhood stock tokens whose `paused` and `oraclePaused` the oracle checks, so the testnet basket uses mirrored Ondo feeds for prices but never Ondo tokens as legs.
- **One tick does everything, in order:** mirror, sample every ready day, settle ended auctions that have a bidder, drip every basket. `drip` pokes the grade first and returns without reverting when no rent is due, and neither contract exposes a last-poke time or the remaining rent, so every tick drips every basket, as `Keeper.s.sol` does; there is no separate poke. The hook names the oracle, the seat auction and the basket factory, so the deployment file holds only the hook, the market feed the oracle keeps internal, and the mirrors.
- **Cron in GitHub Actions** every 15 minutes, gated by the `KEEPER_ENABLED` repository variable, with the key and RPC URLs as secrets.

## Options Considered

| Dimension | Forge `Keeper.s.sol` script (built, #193) | Chainlink Automation | Gelato | Standalone TS service (chosen) |
|---|---|---|---|---|
| Runs on Robinhood Chain | Yes | No | Reported shut down | Yes |
| Mirrors cross-chain feeds | Awkward (several forks per run) | No | No | Yes |
| Unit tests without an RPC | Forge only | n/a | n/a | node:test with fakes |
| Scheduling | External cron | Built in | Built in | GitHub Actions cron |
| New code | A cron wrapper and the mirroring | Upkeep contract | Task config | Service and one workflow |

- **Forge script.** Pros: reuses `RoundHints.sol` and the Demo seeding loop; it exists and stays the tool for the fork and manual runs. Cons for the scheduled testnet keeper: reading two mainnets and writing a testnet in one run means juggling forks; no clean place for retries, dry runs or per-duty error isolation.
- **Chainlink Automation.** Not offered on Robinhood Chain.
- **Gelato.** Reportedly shut down; not a dependency to build on.
- **Standalone TS service.** Pros: one process reads any chain, layers stay testable, dry runs are a swapped transaction sender. Cons: a hand-ported hint finder that must track the Solidity one; GitHub Actions cron is best-effort and can drift or skip.

## Trade-off Analysis

The mirror trades trust for availability: the testnet grade is only as honest as the writer key, which is acceptable for a testnet demo and never for value. The schedule trades precision for zero hosting: a skipped cron run delays sampling, but the oracle tolerates one pending day before freezing and the next tick samples every missed day.

## Consequences

- Easier: the testnet deployment stays graded without manual steps; `check-feeds` verifies the catalog against the live feeds; `--dry-run` shows what a tick would send.
- Harder: the keeper key must hold testnet ETH, and the mirror writer key is a single point of trust for testnet data.
- Harder: two keepers encode the same duties, `Keeper.s.sol` and this service; a change to when `sample`, `settle` or `drip` revert or pay must reach both.

## Action Items

1. [ ] Add `MirrorAggregator` with unit tests.
2. [ ] Build the keeper: domain rules, feed catalog, adapters, CLI and tests in CI.
3. [ ] Deploy the mirrors and protocol to 46630, write `deployments/46630.json`, and set `KEEPER_ENABLED`.

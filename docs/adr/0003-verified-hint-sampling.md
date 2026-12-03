# ADR-0003: Daily grid sampling with verified round hints

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

Chainlink feeds on 4663 update on a 0.5% move or a 24h heartbeat, so rounds are irregular and differ per feed; SPY trades 24/5 while the TSLA and NVDA feeds run 24/7. Covariance needs returns taken at the same instant for every leg. Scanning rounds on-chain is unbounded, and anyone must be able to drive sampling without being trusted.

## Decision

- Sample on a weekday grid at `T(d) = d·86400 + 75900` (21:05 UTC, after the US close in both DST seasons). The contract owns the cursor: `sample(hints)` processes the next weekday after `lastDay` with `T ≤ now`, starting `seedDays` back, so the caller never picks the day.
- The caller passes one round hint per feed, market first. The contract accepts `h` only if `getRoundData(h)` has `0 < updatedAt ≤ T` and `answer > 0`, the next round has `updatedAt > T` or is missing, and `h` is not older than the last sampled round. Otherwise it reverts with `StarrRiskOracle_InvalidHint`.
- The next round is `h + 1`. If that is missing, it is round 1 of the next phase (`((phase + 1) << 64) | 1`), whenever `latestRoundData().roundId > h`.
- Hint 0 means there is no round at or before T. It is valid only if the feed's first round (phase 1, round 1) is missing or later than T, and that asset skips the day. A market hint of 0, or one equal to the last market round, skips the day as a holiday.
- Every verified positive representable close contributes to the log return, including large shocks. The web API computes hints off-chain by binary search.

## Options Considered

| Dimension | NAV on poke | Walk rounds on-chain | Keeper push oracle | Verified hints (chosen) |
|---|---|---|---|---|
| Trust | Caller picks the time | None | Keeper | None |
| Gas per day | Low | Unbounded | Low | About 30k per feed (estimate) |
| Synchrony | Whenever poke runs | Exact at T | Keeper-defined | Exact at T |
| Liveness | Anyone | Anyone | One keeper | Anyone |

- **Basket NAV sampled on poke.** Pros: simplest, no grid. Cons: gameable, because the caller chooses when samples happen and can time them around price moves; irregular spacing breaks annualization.
- **Walk every round on-chain.** Pros: no off-chain component. Cons: rounds per day are unbounded on volatile 24/7 feeds, so gas can exceed the block limit; phase changes need a search.
- **Keeper push oracle.** Pros: cheap and flexible. Cons: a trusted keeper can bias returns and is a single point of liveness, which breaks the rule that inputs are verified, not trusted.
- **Verified hints.** Pros: constant-cost check per feed, no trust, anyone can call. Cons: needs an off-chain search; the phase-boundary and hint-0 rules are subtle and must match the API.

## Trade-off Analysis

The search moves off-chain while verification stays on-chain, and the contract-chosen cursor takes timing away from the caller. The cost is an off-chain helper and careful edge rules, which the API and the contract share: in-phase round ids are contiguous from 1, and `updatedAt` never decreases.

## Consequences

- Easier: the grid is deterministic and reproducible by `model.py`, by the API and by fork tests that scan rounds themselves.
- Harder: someone must call `sample` every grid day; when sampling lags by more than one grid day, `poke` freezes baskets.
- Revisit: multi-day batches per call, and the hint rules if Chainlink changes proxy round semantics.

## Action Items

1. [x] Implement `sample` with `MockAggregator` tests for the first round, the last round, a phase gap, hint 0 and `T == updatedAt` ([#33](https://github.com/sebastianlujan/STAAR/pull/33)).
2. [ ] Implement `ComputeRoundHints` in `web/` against the same invariants.

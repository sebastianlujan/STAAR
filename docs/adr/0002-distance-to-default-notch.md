# ADR-0002: Distance-to-default notch from a trusted reporter

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

Volatility alone ignores leverage: two stocks with the same σ can carry very different default risk. Balance-sheet data is not on-chain, and every Robinhood Stock Token shares one unrated issuer, so issuer credit cannot tell baskets apart; it is shown through `ISSUER_CRM` and `sri()` for display only. Any credit signal therefore needs a trusted input, and its influence must be bounded.

## Decision

- Compute a naive Merton distance to default (Bharath & Shumway 2008) per leg: `E = lastPrice/uiMultiplier · shares`, `σ_E = √(252·var_i)`, `σ_V = E/(E+F)·σ_E + F/(E+F)·(0.05 + 0.25·σ_E)` and `DD = (ln((E+F)/F) − σ_V²/2)/σ_V`, with T = 1 and zero drift. F = 0 counts as safe.
- An owner-set reporter, the maintainer's EOA in the demo, calls `report(token, shares, debtUsd, periodEnd, sourceHash)`, where `debtUsd` is short-term debt plus half of long-term debt. Price and σ_E come from the oracle, so DD moves daily between reports.
- The owner marks ETFs and financial firms `ddExempt`. A report expires 135 days after `periodEnd`. Basket DD is value-weighted over covered legs and applies only when they hold at least 50% of the weight.
- DD ≥ `ddSafe` (4) gives −1 notch and DD < `ddDistress` (1.5) gives +1; the total adjustment stays within ±1 (ADR-0001).

## Options Considered

| Dimension | No credit notch | EMS notch | DD notch (chosen) | Agency ratings |
|---|---|---|---|---|
| Reported inputs | None | Several ratios per firm | Shares and debt | A rating per firm |
| Update cadence | — | Quarterly | Daily, through price and σ | On rating actions |
| Trust | None | Reporter, for every ratio | Reporter, capped at ±1 | Licensed data provider |
| Coverage | — | Operating firms | Operating firms | None for this issuer |

- **No credit notch.** Pros: no trust assumption. Cons: a leveraged issuer grades the same as an unlevered one with equal σ.
- **EMS notch.** Pros: matches the original pitch. Cons: more reported numbers widen the reporter's influence; stale for up to a quarter; undefined for ETFs and financial firms.
- **DD notch.** Pros: two reported numbers, with the rest on-chain; a standard default predictor. Cons: a trusted reporter; the naive σ_V and the debt proxy are approximations; the zones are uncalibrated.
- **Agency ratings.** Pros: market standard. Cons: the token issuer is unrated, and ratings of the underlying firms are licensed off-chain data with no on-chain source.

## Trade-off Analysis

DD buys a leverage signal for one trusted input. That trust is bounded by the ±1 cap, the 135-day expiry, the 50% coverage rule, `sourceHash` for audit and the owner's ability to rotate the reporter, so a malicious reporter can move a basket by one notch at most. Exempting ETFs (no operating balance sheet) and financial firms (leverage is the business model) avoids meaningless or false distress readings.

## Consequences

- Easier: leverage enters the grade with minimal reported data, and DD reacts daily to price and volatility.
- Harder: the reporter must refresh every quarter or legs drop out of coverage; the trust assumption must be disclosed.
- Revisit: the zone thresholds, from a DD calibration study; automated inputs through Chainlink Functions or zkTLS over SEC XBRL.

## Action Items

1. [ ] Implement `report` and `distanceToDefault`, with tests on DD arithmetic, zone edges, expiry and coverage; this follows the hook and grade work.
2. [ ] Calibrate `ddSafe` and `ddDistress` from historical DD percentiles (deferred study).

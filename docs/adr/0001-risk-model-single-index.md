# ADR-0001: Single-index EWMA risk model with PRIIPs-inspired bands

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

STARR baskets need an on-chain risk grade: the hook sets the swap fee by notch, and the seat auction will set the minimum rent by notch. On Robinhood Chain (4663) the only verified inputs are Chainlink price feeds, one per stock token plus SPY as the market factor. The grade must reward diversification, fit in a keeper transaction and be reproducible off-chain by `sim/starr_sim/model.py`. The original STARR pitch used a Bondi-style Altman Z-score / EMS model. `docs/risk-oracle.md` is the normative spec.

## Decision

- Track daily EWMA moments (λ = 0.97, bias-corrected by `1 − λⁿ`): SPY variance, and each leg's variance and covariance with SPY.
- Split each leg into `β_i = cov_i / varM` and `idio_i = max(0, var_i − β_i²·varM)`. Basket variance is `σ_b² = 252·[(Σ w_i β_i)²·varM + Σ w_i²·idio_i]`, with value weights from units × last price.
- Map annualized `σ_b` to PRIIPs-inspired MRM bands: A < 12%, B 12–20%, C 20–30%, D ≥ 30%. Notches run from 0 (A+) to 11 (D−) with base notches 1, 4, 7 and 10; adjustments (ADR-0002, short history) are clamped to ±1.
- A worse notch applies at once; a better one applies only after `hysteresis` seconds (5 days by default).
- Legs with fewer than 30 samples add +1 notch, since early estimates are noisy.

## Options Considered

| Dimension | Altman Z / EMS | Correlation = 1 bound | Full covariance | Single-index (chosen) |
|---|---|---|---|---|
| Inputs | Quarterly accounting ratios, off-chain | Leg variances | Every pair covariance | Leg variance, covariance with SPY |
| Storage | Reported ratios per issuer | O(N) | O(N²) | O(N), 2 slots per feed |
| Diversification credit | None | Never | Full | Idiosyncratic part |
| Coverage | Operating firms only | Any feed | Any feed | Any feed |
| Complexity | Medium, plus a trusted reporter | Low | High | Medium |

- **Altman Z / EMS (Bondi-style).** Pros: familiar credit language. Cons: needs quarterly ratios that only a trusted reporter can bring on-chain; undefined for ETFs, which have no operating balance sheet, and miscalibrated for banks and insurers, whose leverage is their business; it measures credit rather than market risk and refreshes only quarterly.
- **Correlation = 1 bound (`σ_b ≤ Σ w_i σ_i`).** Pros: trivial and conservative. Cons: never rewards diversification, so curation cannot improve a grade.
- **Full covariance matrix.** Pros: exact basket variance. Cons: O(N²) storage and writes per sample; feeds update asynchronously (0.5% deviation or 24h heartbeat), so pairwise correlations are biased toward zero (the Epps effect) across N(N−1)/2 noisy estimates.
- **Single-index.** Pros: O(N) state, only verified prices, diversifies away idiosyncratic risk but not market risk. Cons: ignores residual correlation such as a shared sector; noisy on the ~110 grid days of feed history; inspired by PRIIPs but not compliant (no multi-year history, no Cornish-Fisher).

## Trade-off Analysis

The single-index model gives up exactness on residual correlation in exchange for linear gas and storage and far fewer estimated parameters. A full matrix is only more exact with synchronous data that the feeds do not provide. Z/EMS answers a credit question; that role goes to the capped DD notch in ADR-0002.

## Consequences

- Easier: the grade uses on-chain data only, `riskOf` is one storage read, and diversification lowers fees and rent.
- Harder: a sector-concentrated basket can grade better than its true risk.
- Revisit: λ, hysteresis and `seedDays` once the sim calibrates them; a multi-factor model if concentration matters.

## Action Items

1. [x] Implement sampling, EWMA moments and the grade, with `FactorPathSim` tests (β̂ within ±0.15, σ̂ within ±15%, a diversified basket grades better than a single leg) ([#33](https://github.com/sebastianlujan/STAAR/pull/33), [#35](https://github.com/sebastianlujan/STAAR/pull/35), [#41](https://github.com/sebastianlujan/STAAR/pull/41)).
2. [ ] Add the parity fixture against `model.py` (σ within 1%).

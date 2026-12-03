# StarrRiskOracle spec

The oracle grades each basket with a risk notch, 0 (A+) to 11 (D−), plus a `frozen` flag. The hook and the seat auction read both through `riskOf()`. All math is in WAD (1e18) unless stated otherwise. `sim/lvr.py` calibrates the hook fees and seat rent floors; `sim/risk.py` is a Python reference model of this grade for parity checks.

## Inputs

| Input | Source | Trust |
|---|---|---|
| Prices | Chainlink AggregatorV3 per asset; the market factor is the SPY feed | verified on-chain |
| Round hints | anyone (the demo and tests find them with `RoundHints`; a web API is planned) | checked on-chain, never trusted |
| Token state | `paused()`, `oraclePaused()`, `uiMultiplier()` | on-chain |
| Shares, debt | reporter role (planned, not implemented) | would be trusted to move a grade by at most 1 notch |
| Asset registry | owner (`token → feed`, DD exemption) | owner |

## 1. Daily grid sampling

- **Grid days.** Day `d` is the day index since the Unix epoch. Its sample time is `T(d) = d·86400 + 75900`, which is 21:05 UTC, after the US close in both DST seasons. Only weekdays count (`(d + 4) % 7` not in {0, 6}).
- **The cursor.** `sample(hints)` processes the next weekday after `lastDay` whose `T(d) ≤ now`. On the first call the start is the current day index minus `seedDays` (calendar days), so the caller never picks the day.
- **Units.** `lastPrice` is the feed answer scaled to WAD (`answer · 10^(18 − decimals)`). Every feed is therefore on one scale.
- **Hints.** `hints[0]` is for the market feed, then one per registered asset, in registry order. A hint `h` is valid when:
  - `getRoundData(h)` has `0 < updatedAt ≤ T` and `answer > 0`
  - the next round is after T, or is missing. The next round is `h + 1` within the phase; if that is missing, it is the first round of the next phase, if one exists (`latestRoundData().roundId > h`).
  - `h` is not older than the asset's previous sampled round
  - Any invalid hint reverts with `StarrRiskOracle_InvalidHint(feed, hint)`.
- **Holidays.** If the market hint equals the market's last sampled round, the day is skipped: the cursor advances and no moments are updated.
- **Large price moves.** All verified positive representable closes contribute their full log return. A large change alone cannot distinguish a real shock from a feed unit discontinuity. An asset's first sample only sets its reference price.

## 2. EWMA single-index moments

- **Updates.** With λ = `params.lambda` (0.97):
  - market: `varM ← λ·varM + (1−λ)·rM²` when `rM` is valid
  - asset i: `var_i ← λ·var_i + (1−λ)·r_i²` and `cov_i ← λ·cov_i + (1−λ)·r_i·rM`, only when both `r_i` and `rM` are valid
  - each update also increments that series' sample count `n`
- **Bias correction.** Divide each moment by `1 − λⁿ`, computed as `expWad(n·ln λ)`, with `ln λ` cached at construction.
- **Factor split.**
  - `β_i = cov_i / varM`
  - `idio_i = max(0, var_i − β_i²·varM)`
- **Basket variance.**
  - Weights: `w_i = units_i·lastPrice_i / Σ units·lastPrice`.
  - `σ_b² = 252 · [ (Σ w_i β_i)²·varM + Σ w_i²·idio_i ]`, and `σ_b = √σ_b²` (annualized).

## 3. Grade

| σ_b | Letter | Base notch |
|---|---|---|
| < 12% | A | 1 |
| 12–20% | B | 4 |
| 20–30% | C | 7 |
| ≥ 30% | D | 10 |

The bands come from the PRIIPs MRM VEV edges (Reg. 2017/653 Annex II): MRM ≤ 3, 4, 5, and 6–7.

**Adjustment** (positive means worse), then the final notch is clamped to [0, 11]:
- +1 if any leg has fewer than 30 samples
- Planned, not implemented: −1 if the basket's DD zone is safe, +1 if it is distress (section 4), with the total clamped to [−1, +1]

So today the notch is a base plus 0 or +1: 1, 2, 4, 5, 7, 8, 10 or 11. Notches 0, 3, 6 and 9 need the −1 step. The fee and rent tables already carry all 12 entries.

**Hysteresis.**
- A worse or equal notch applies immediately and clears any pending upgrade.
- A better notch becomes pending: `pendingNotch` tracks the worst candidate seen since `pendingSince`. It applies once `now − pendingSince ≥ params.hysteresis`.

**Credit display only.** `ISSUER_CRM = 4`: the issuer is unrated (CQS 5), mapped down one step for a holding period of a year or less. `sri(mrm, crm)` returns the PRIIPs pt 52 matrix value. Neither feeds into the notch.

## 4. Distance to default (planned, not implemented)

`IFundamentalsRegistry` declares `setReporter` and `report(token, shares, debtUsd, periodEnd, sourceHash)`, and the constructor stores `ddSafe` and `ddDistress`, but `StarrRiskOracle` does not implement the registry and no DD adjustment runs. The plan: a naive Merton DD (Bharath & Shumway 2008) per leg from reported shares and debt, value-weighted over the basket, with safe at DD ≥ `ddSafe` (4) and distress below `ddDistress` (1.5). See [ADR 0002](adr/0002-distance-to-default-notch.md).

## 5. Frozen

`poke(basket)` sets `frozen` when any of these hold:
- a leg's `paused()` or `oraclePaused()` is true, or the call reverts
- a leg's feed is stale. `now − latest updatedAt` may be at most 25h, or 73h when `now` falls on Sat, Sun or Mon. A holiday therefore fails closed.
- sampling is more than one grid day behind the latest ready day
- a leg is not registered or has no samples, or the market has no samples

Separately, `riskOf()` returns `(11, true)`, the worst notch and frozen, for a basket that has never been poked. It also reads frozen once the last `poke` is older than the feed max age above (25h, or 73h on Sat, Sun or Mon), so a grade nobody refreshes fails closed.

Errors:
- `basketSigma` reverts with `UnknownAsset` for an unregistered leg, whereas `poke` freezes the basket instead.
- Empty or mismatched `legs()` arrays revert with `InvalidBasket` in both functions.
- `sri` reverts with `InvalidClass` when a class is out of range (MRM 1–7, CRM 1–6).

## API

| Function | Access | Effect |
|---|---|---|
| `setAsset(token, feed, ddExempt)` | owner | registers or updates an asset. Each feed serves one token and can't be `MARKET_FEED` (`FeedInUse`). The feed can't change once the asset has been sampled (`FeedLocked`). |
| `setReporter(reporter)` | owner | planned, not implemented |
| `report(token, shares, debtUsd, periodEnd, sourceHash)` | reporter | planned, not implemented |
| `sample(hints)` | anyone | processes one grid day |
| `poke(basket)` | anyone | recomputes and stores a basket's risk |
| `riskOf(basket)` | view | `(notch, frozen)`, one storage slot read; frozen also once the last `poke` is past the max age |
| `basketSigma(basket)` | view | `(sigma, beta)`, for the API |
| `sri(mrm, crm)` | pure | PRIIPs matrix |

The constructor takes the owner, the market feed and `Params {lambda, hysteresis, seedDays, ddSafe, ddDistress}`. The deploy script reads them from `sim/out/params.json` when it has `oracle` keys. The calibrated file holds only the hook fees and rent floors, so the oracle uses the defaults in `Deploy._loadParams`.

Access errors (`OnlyOwner`, `ZeroAddress`) and `OWNER()` live in `IStarrAccess`, which both `IRiskSampler` and `IFundamentalsRegistry` extend.

`IBasket.legs()` returns `(address[] tokens, uint256[] units)`.

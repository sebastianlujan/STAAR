# sim

`lvr.py` sets the swap fee and the seat rent floor of each risk notch from a loss-versus-rebalancing (LVR) model and the basket's feed history. It writes `out/params.json`, which `contracts/script/Deploy.sol` reads (`_loadParams`).

`risk.py` is a floating-point reference of `StarrRiskOracle`'s grade, to check the Solidity results; see [Reference model](#reference-model).

## Run

From the repository root, with Python 3.10+ and the standard library only:

```sh
python3 sim/lvr.py                    # prints the tables below, rewrites sim/out/params.json
python3 -m unittest discover -s sim   # no network
```

The first run reads every round of the market and Tech basket feeds in `Deploy.sol` (SPY, QQQ, NVDA, TSLA: about 6,400 `getRoundData` calls in batches of 50, under two minutes) from the official Robinhood Chain RPC, falling back to `robinhood.drpc.org`, whose free plan caps a batch at 3 calls. It caches them in `sim/out/rounds.json` (gitignored; delete it to refetch). The window ends at the 2026-11-30 close (`END_DATE`) and past rounds never change, so a rerun writes the same `params.json`.

## Data

Closes follow the oracle's grid: each weekday at 21:05 UTC, the last round at or before that time, skipping a day whose SPY round did not move (a holiday). Volatility is zero-mean, annualized over 252 days, and the historical fee calibration retains its original absolute log-return filter of 0.5 across the June 22–23 feed-unit transition. The risk oracle and its replay now retain large moves. A new fee calibration would require independent validation of source units. The basket is one share of each leg, as deployed.

| Series, 113 grid days to 2026-11-30 | Realized σ |
|---|---|
| SPY (market) | 16.4% |
| QQQ | 26.3% |
| NVDA | 59.6% |
| TSLA | 54.1% |
| Basket, QQQ + NVDA + TSLA | 34.6% (grade D) |

## Model

1. **σ per notch.** The oracle's letter bands are A below 12%, B 12-20%, C 20-30% and D from 30% ([risk-oracle.md](../docs/risk-oracle.md)). Each band is split in thirds and each notch takes its third's midpoint, so a base notch (A, B, C, D) sits at its band's midpoint and its + and - notches one third lower and higher. D is open-ended, so it is capped at the most volatile leg's realized σ rounded up to 5% (NVDA, 60%): a long-only basket is never more volatile than its most volatile leg.
2. **LVR.** A full-range constant-product position loses σ²/8 of its value per year to arbitrage (Milionis, Moallemi, Roughgarden and Zhang 2022, "Automated Market Making and Loss-Versus-Rebalancing"). A seeded Monte Carlo of a pool arbitraged each trading day matches it within 1% (`test_lvr.py`). Concentration cancels: a tick-spacing-60 position's LVR and its share of the fees both scale with its active liquidity L, so depth is counted as full-range-equivalent TVL (2L√P), not deposited capital.
3. **Fee.** The LP break-even fee is annual LVR over annual turnover, `fee = σ²/8 / (252 τ)`, with τ the daily volume over full-range-equivalent TVL. It is rounded to whole pips, floored at 100, capped at StarrHook's 999,998 and kept non-decreasing in notch.
4. **Rent floor.** `minRent = fee × V_ref` per 1-day term, in USDG units (6 decimals). The seat holder earns the fee on the volume and pays the rent, so its break-even volume is V_ref at every notch. Above the fee floor, the rent equals one day's LVR on a pool of V_ref / τ = 1M USD depth, so it makes that pool's LPs whole during a term; deeper pools draw bids above the floor.

## Assumptions and sensitivity

| Assumption | Value | Why | Sensitivity |
|---|---|---|---|
| τ, daily volume / full-range-equivalent TVL | 0.1 | Cautious for a new pool; with LPs concentrated 5x around the price it is half the deposited capital each day | Fee ∝ 1/τ, below |
| V_ref, reference daily volume | 100,000 USD | A modest first pool, 1M USD of depth at τ = 0.1 | minRent ∝ V_ref; the placeholders broke even near 20,000 USDG/day |
| Fee floor | 100 pips | The smallest standard Uniswap fee tier; keeps `minRent[0] > 0`, which StarrSeatAuction requires | Binds below σ = 14.2% (A+ to B+), under SPY's 16.4% |
| D cap | 60% | The most volatile leg's σ, rounded up | The PRIIPs MRM 6/7 edge, 80%, gives D+ 729, D 1500, D- 2548 pips |
| σ per notch | Band thirds | Base notch at the band midpoint; + and - step a third | The live basket's 34.6% grades D, whose 45% over-covers its LVR by 1.7x |

| τ | Fee B (pips) | C | D | D- |
|---|---|---|---|---|
| 0.05 | 254 | 620 | 2009 | 3001 |
| **0.1** | **127** | **310** | **1004** | **1500** |
| 0.2 | 100 | 155 | 502 | 750 |
| 0.5 | 100 | 100 | 201 | 300 |

Not modeled: fees also cut arbitrage losses (Milionis, Moallemi and Roughgarden 2023), so σ²/8 overstates the net loss and the schedule errs toward LPs; LP capital cost and gas; a term spans a calendar day, so a weekend term pays a weekday floor while the 24/5 feeds barely move.

## Result

| Notch | Grade | σ | LVR per year | Fee (pips) | Fee | minRent (USDG/day) |
|---|---|---|---|---|---|---|
| 0 | A+ | 2.0% | 0.005% | 100 | 0.0100% | 10.00 |
| 1 | A | 6.0% | 0.045% | 100 | 0.0100% | 10.00 |
| 2 | A- | 10.0% | 0.125% | 100 | 0.0100% | 10.00 |
| 3 | B+ | 13.3% | 0.222% | 100 | 0.0100% | 10.00 |
| 4 | B | 16.0% | 0.320% | 127 | 0.0127% | 12.70 |
| 5 | B- | 18.7% | 0.436% | 173 | 0.0173% | 17.30 |
| 6 | C+ | 21.7% | 0.587% | 233 | 0.0233% | 23.30 |
| 7 | C | 25.0% | 0.781% | 310 | 0.0310% | 31.00 |
| 8 | C- | 28.3% | 1.003% | 398 | 0.0398% | 39.80 |
| 9 | D+ | 35.0% | 1.531% | 608 | 0.0608% | 60.80 |
| 10 | D | 45.0% | 2.531% | 1004 | 0.1004% | 100.40 |
| 11 | D- | 55.0% | 3.781% | 1500 | 0.1500% | 150.00 |

`params.json` holds `hook.feeByNotch` and `auction.minRent`, plus a `model` block with these inputs that `Deploy` ignores. It has no `oracle` keys, so the oracle keeps the defaults in `_loadParams`.

## Reference model

`risk.py` replays the oracle's grade from [risk-oracle.md](../docs/risk-oracle.md), one function per oracle step: grid days (`next_day`), the EWMA moments with their `1 − λⁿ` bias correction (`Series`), the beta and idiosyncratic split (`split`), the single-index basket σ (`basket_sigma`), the band's base notch plus the short-history +1 (`notch_of`, `adjustment`) and the upgrade hysteresis (`store`). It uses the parameters the deploy uses, the `_loadParams` defaults (λ = 0.97, 5-day hysteresis), and `test_risk.py` fails if `Deploy.sol` or `params.json` changes them. The distance-to-default step is not built in the oracle, so it is not modeled. Holidays are the caller's job, as in `lvr.daily_closes`: pass only the days the oracle samples.

`parity.py` pins the Solidity to it: it grades a seeded 60-day path (SPY-like market, three legs) and writes the path and the expected σ, betas and notch to `contracts/test/fixtures/parity.json`. `UnitParity` (`contracts/test/unit/oracle/Parity.t.sol`) replays that path through the real oracle and checks σ and betas within 1% and the notch exactly; `test_parity.py` fails if the committed fixture no longer matches the model. After changing `risk.py`, run `python3 sim/parity.py` and commit the fixture.

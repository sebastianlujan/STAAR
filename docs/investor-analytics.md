# Investor allocation preview

The Python allocation model provides a read-only Markowitz analysis. Execution, new basket versions and Minkowski routing remain outside this release.

## Run locally

```sh
python3.13 -m venv .venv-analytics
.venv-analytics/bin/pip install -r sim/allocation/requirements.txt
.venv-analytics/bin/python -m unittest sim.allocation.test_model
```

## Calculation contract

The model uses the last contiguous usable history, up to 252 daily returns and at least 60. Missing samples and skipped weekday records reset the window; repeated SPY rounds are holidays and do not add artificial zero-return days. Daily return means shrink 50% toward the cross-sectional mean. Ledoit–Wolf covariance is annualized by 252. Long-only weights sum to one, and the default per-asset cap is `max(0.4, 1/N)`. Fifty target returns are solved using constrained SLSQP; only validated, nondominated solutions are shown. Failed targets are counted. The highest return-to-risk highlight requires positive expected return. It is not a Sharpe ratio based on a verified risk-free asset.

Historical candidate/equal-weight statistics replay buy-and-hold drift from the starting allocation. Current-basket history uses the actual immutable units. Beta and CVaR are historical; the frontier volatility/risk contributions use the fitted covariance. CVaR95 averages the worst `ceil(5% × samples)` daily returns and exposes that count. Short histories and small tails are uncertain. No dividends, LP fees, fee-seat income, or yield promises are added. There is no token-basis, issuer-default or liquidity guarantee.

## Collect real daily data

Run from `web/`, using the deployment config and its **actual SPY market feed**:

```sh
node scripts/collect-allocation.mjs \
  --config ../ops/fork/config.json \
  --rpc "$ANALYTICS_RPC" \
  --market-feed "$ANALYTICS_MARKET_FEED"
```

These variables are operator configuration, never browser inputs. The configured oracle registers each leg's feed. The collector checks the RPC chain, reads basket units and registry feeds at one block, walks consecutive feed rounds (including proxy phase transitions), and selects the last observation at or before each weekday's 21:05 UTC grid. It never uses chart history or stride sampling. The SPY address is explicitly supplied because the deployed oracle does not expose its immutable market feed getter.

The collector examines 400 calendar days, bounds each feed walk to 100,000 rounds, and fails without publishing a partial basket on RPC/round errors. An archive-capable RPC is recommended: the short state-retention window of the public fork source can expire during collection. The output records the registry, market feed, chain, block, feed addresses, round IDs, daily prices and completeness. Files are atomically replaced per basket at `sim/allocation/data/<chain>-<lowercase-basket>.json`. `--out` overrides this directory.

Schedule this command after each daily oracle sample. Refreshing data changes the dataset hash and invalidates cached calculations. Collection prints counts and block identity; failures exit nonzero. Operational monitoring should alert on a failing collection job and on `historyEnd` exceeding 25 hours (73 hours over the weekend). Use **history time**, not collection time, to determine staleness.

## Verification and walk-forward evaluation

```sh
.venv-analytics/bin/python -m unittest sim.allocation.test_model
.venv-analytics/bin/python -m sim.allocation walk-forward
.venv-analytics/bin/python -m sim.allocation walk-forward --dataset sim/allocation/data/<chain>-<basket>.json
node --test web/scripts/collect-allocation.test.mjs
```

Walk-forward evaluation fits only preceding data, holds for 21 observations without intra-period rebalancing, and compares the chosen allocation against actual basket units, equal-weight buy-and-hold and SPY. It returns each adverse or favorable period without aggregating away losses, plus sensitivity runs at 25% and 75% mean shrinkage around the default 50%. Default execution costs remain unknown, so these are gross results, not evidence of net outperformance. Changing model assumptions requires a new model version and evaluation; synthetic results are never promoted to market evidence.

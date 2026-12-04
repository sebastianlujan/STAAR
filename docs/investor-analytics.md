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

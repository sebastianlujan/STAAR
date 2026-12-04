# STARR mechanism-design experiments

This is a reproducible **synthetic research sandbox**, dated 2026-12-02. It is not an EVM fork, market backtest, implementation of BRO-AMM, or safety certification. No production contract was changed.

Read [RESEARCH.md](RESEARCH.md) for conclusions, equations, protocol comparisons, source links, and limitations.

## Run

Python 3.14, NumPy 2.4.5 and Matplotlib 3.10.9 were available for this run. No dependency was installed. Run from this directory:

```sh
python3 -m unittest -v test_model.py
python3 run.py
```

The runner overwrites only `results/` and `figures/` here. A full run takes approximately 15 seconds on the development machine, after the plotting font cache is built. It performs 5,440 AMM policy/path evaluations plus training/validation and the separate allocation experiment. It requires no network, wallet, RPC, secret or transaction.

## Files

- `model.py`: exact constant-product reserve accounting, fee ownership, causal experimental policies, and BRO-inspired marginal-integral charges.
- `test_model.py`: 11 tests for conservation, arbitrage sizing, no-news round trips, fee signs/bounds, bond caps, charge additivity and reproducibility.
- `run.py`: fixed training grid, untouched test seeds, stress scenarios, allocation study and charts.
- `results/metadata.json`: source hashes, repository snapshot, parameters, versions, seed ranges and limitations.
- `results/paths.csv`: every AMM path result; `mechanisms.csv`: summaries; `paired_differences.csv`: paired normal-approximation confidence intervals.
- `results/allocations.csv`, `allocation_grid.csv`: separate basket study at matched exposure, plus explicitly labelled cash sensitivity.
- `results/rent_feasibility.csv`, `residual_correlation.csv`: algebraic diagnostics, not empirical estimates.
- `figures/mechanism_tradeoffs.png`, `allocation_risk.png`: standalone research charts.

## Interpretation rules

The reported basket volatility is a reference from `sim/out/params.json`; its raw historical rounds are absent. Covariances, order flow, outside-venue costs and future paths are assumed, not estimated from STARR traders. Base demand has mean 120bps of venue preference; the elastic-demand stress lowers it to 12bps. This choice materially affects fills and income.

The AMM is full-range constant product. The unseated baseline retains input fees in reserves (v2-style compounding), unlike v4 LP fee claims that do not automatically increase active liquidity. Real Uniswap v4 concentrated liquidity, tick crossing, liquidity-provider entry/exit, auction competition, routing and gas require a later fork/replay experiment. The seated model credits swap fees to a separate bidder and rent to LPs. It does not grant the bidder exclusive arbitrage rights or model its own arbitrage strategy.

Time uses 24-hour synthetic sessions and a 252-session volatility year. The `market_closure` output label is an **oracle-grace proxy**, with a 73-hour freshness threshold; it does not reproduce a real exchange calendar or unavailable hedges. Outside execution remains available at the model price.

A 95% tail metric uses only 10 of 200 normal test paths and 3 of 60 stress paths. It describes these simulated paths, not a production loss bound. Candidate-grid outcomes are not a globally optimized frontier. All positions are marked at a latent model price, not guaranteed executable liquidation prices.

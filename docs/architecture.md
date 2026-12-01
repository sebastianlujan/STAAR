# STARR architecture

STARR (Stack on ARRs) runs curated baskets of Robinhood Stock Tokens on Uniswap v4, on Robinhood Chain (4663).

- **Managers** bid rent for the pool's manager seat (`StarrSeatAuction`); the rent goes to in-range LPs.
- **The minimum rent** is the Adjusted Risk Rent (ARR). It rises with the basket's risk grade.
- **Manager fees** are capped at 5 bps. The hook's `afterSwap`, with `afterSwapReturnDelta`, takes the fee on the swap's unspecified currency and mints it as ERC-6909 claims to `seat()`'s beneficiary: the manager during a term, otherwise the auction, which escrows the claims until `drip()` donates them to in-range LPs with the vested rent.

Design rules:

- Uniswap v4 is used as deployed. STARR adds contracts, each with one job.
- The hook stays thin. Risk is computed off the swap path; the hook only reads a stored grade.
- Inputs are verified, not trusted. Chainlink round hints are checked on-chain. A fundamentals reporter, trusted to move a grade by at most one notch, is planned, not built.
- It fails closed: an unset grade, a frozen leg or a grade not poked for 25h (73h Sat to Mon) halts swaps and bids; LP exits still work.

Legend: green nodes are built; Uniswap, Chainlink and the stock tokens are deployed by others. Planned, not built: the web hints API, the keeper, the Python sim, the reporter and a basket vault (the demo uses a fixed basket).

## 1. System

```mermaid
flowchart LR
  subgraph Actors
    H[Basket holder]; T[Trader]; M[Manager]; LP[LP]; R[Reporter]; K[Keeper / anyone]
  end
  subgraph Web["web/ - Next.js API (planned)"]
    A1["GET /api/feeds/:feed/hints"]; A2["GET /api/baskets/:basket/risk"]
  end
  subgraph Offline["sim/ - Python (planned)"]
    S["calibration studies"] -->|params.json| DP[Deploy script]
  end
  subgraph Chain["Robinhood Chain 4663"]
    UR[UniversalRouter]; PM["PoolManager (Uniswap v4)"]; HK[STARR Hook]
    V[BasketVault]; SA[SeatAuction]; RO[StarrRiskOracle]
    CL[Chainlink feeds]; ST[Stock tokens]
  end
  H -->|mint / redeem in-kind| V --> ST
  T --> UR --> PM -->|beforeSwap / afterSwap| HK
  HK -->|riskOf| RO
  HK -->|"seat()"| SA
  HK -->|fee claims, seated| M
  HK -->|fee claims, unseated| SA
  M -->|bid rent| SA -->|"drip: donate rent and escrowed claims"| PM -->|rent and fees| LP
  SA -->|riskOf| RO
  R -->|shares, debt| RO
  RO -->|getRoundData| CL
  RO -->|paused, oraclePaused| ST
  K --> A1 -->|getRoundData| CL
  K -->|sample with hints| RO
  A2 -->|riskOf| RO
  DP -->|deploys with params| RO
  classDef now fill:#d1fae5,stroke:#059669
  class RO,HK,SA,DP now
```

## 2. Risk grade pipeline

A single-index (beta-to-SPY) volatility model sets the base grade. A short history adds one notch. A Merton distance-to-default notch of at most one step is planned, not built.

```mermaid
flowchart TD
  CL["Chainlink rounds: 0.5% move or 24h"] --> G["Weekday grid T = 21:05 UTC"]
  G --> HN["Hints from anyone: last round at or before T, per asset"]
  HN --> S["sample: verify hints, skip holidays, drop abs(r) >= 50%"]
  S --> E["EWMA lambda 0.97: var_SPY, cov_i, var_i"]
  E --> B["beta_i = cov_i / var_SPY; idio_i = var_i - beta_i^2 * var_SPY"]
  B --> P["basket var = 252 * ((sum w*beta)^2 * var_SPY + sum w^2 * idio)"]
  P --> L["PRIIPs bands: <12% A, 12-20% B, 20-30% C, >=30% D"]
  R["Reporter: shares, debt (planned)"] -.-> N
  L --> N["Notch +1: short history; +/-1 DD zones (planned)"]
  N --> Y["Hysteresis: worse now, better after N days"]
  ST["Token state: paused, oraclePaused, stale price"] --> F[frozen flag]
  Y --> O["riskOf: notch 0..11 (A+ to D-), frozen, or stale 25h after the last poke"]
  F --> O
  O --> HK["Hook: fee cap by notch, halt if frozen"]
  O --> SA["SeatAuction: minimum rent (ARR) by notch"]
```

## 3. Web API layers (planned, not built)

No `web/` API exists yet; the grade card in `web/grade-card` reads the chain directly. The planned layers follow Clean Architecture: dependencies point inward. Use cases depend only on ports, so tests swap in in-memory fakes.

```mermaid
flowchart TD
  RT["app/api/**/route.ts: zod parse, call use case"] --> C["interface/http/container.ts: composition root"]
  C --> U["application/use-cases: GetBasketRisk, ComputeRoundHints"]
  C --> I["infrastructure/repositories: ViemRiskOracleRepository, ViemChainlinkFeedRepository"]
  U --> P["application/ports: RiskOracleRepository, PriceFeedRepository"]
  U --> D["domain: RiskGrade, GridDay (pure)"]
  I -. implements .-> P
  F["tests/unit: in-memory fakes"] -. implements .-> P
  I --> RPC[("RPC 4663")]
```

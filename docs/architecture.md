# STARR architecture

STARR (Stack on ARRs) runs curated baskets of Robinhood Stock Tokens on Uniswap v4, on Robinhood Chain (4663).

- **Managers** bid rent to LPs for the right to manage a basket.
- **The minimum rent** is the Adjusted Risk Rent (ARR). It rises with the basket's risk grade.
- **Manager fees** are capped and paid to the seat holder as ERC-6909 claims it pulls. With no seat holder, the capped fee is donated to LPs with the rent.

Design rules:

- Uniswap v4 is used as deployed. STARR adds contracts, each with one job.
- The hook stays thin. Risk is computed off the swap path; the hook only reads a stored grade.
- Inputs are verified, not trusted. Chainlink round hints are checked on-chain. The fundamentals reporter is the only trusted input, and it can move a grade by at most one notch.
- It fails closed: an unset grade or a frozen leg halts the pool.

Legend: green nodes are built in the first milestone; the others come later.

## 1. System

```mermaid
flowchart LR
  subgraph Actors
    H[Basket holder]; T[Trader]; M[Manager]; LP[LP]; R[Reporter]; K[Keeper / anyone]
  end
  subgraph Web["web/ - Next.js API"]
    A1["GET /api/feeds/:feed/hints"]; A2["GET /api/baskets/:basket/risk"]
  end
  subgraph Offline["sim/ - Python"]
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
  HK -->|manager fee as ERC-6909 claims| M
  M -->|bid rent| SA -->|donate rent| PM -->|rent| LP
  SA -->|riskOf| RO
  R -->|shares, debt| RO
  RO -->|getRoundData| CL
  RO -->|paused, oraclePaused| ST
  K --> A1 -->|getRoundData| CL
  K -->|sample with hints| RO
  A2 -->|riskOf| RO
  DP -->|deploys with params| RO
  classDef now fill:#d1fae5,stroke:#059669
  class RO,A1,A2,S,DP now
```

## 2. Risk grade pipeline

A single-index (beta-to-SPY) volatility model sets the base grade. A Merton distance-to-default notch adjusts it by at most one step.

```mermaid
flowchart TD
  CL["Chainlink rounds: 0.5% move or 24h"] --> G["Weekday grid T = 21:05 UTC"]
  G --> HN["API hints: last round at or before T, per asset"]
  HN --> S["sample: verify hints, skip holidays, drop abs(r) >= 50%"]
  S --> E["EWMA lambda 0.97: var_SPY, cov_i, var_i"]
  E --> B["beta_i = cov_i / var_SPY; idio_i = var_i - beta_i^2 * var_SPY"]
  B --> P["basket var = 252 * ((sum w*beta)^2 * var_SPY + sum w^2 * idio)"]
  P --> L["PRIIPs bands: <12% A, 12-20% B, 20-30% C, >=30% D"]
  R["Reporter: shares, debt"] --> N
  L --> N["Notch +/-1: Merton DD zones, short history"]
  N --> Y["Hysteresis: worse now, better after N days"]
  ST["Token state: paused, oraclePaused, stale price"] --> F[frozen flag]
  Y --> O["riskOf: notch 0..11 (A+ to D-), frozen"]
  F --> O
  O --> HK["Hook: fee cap by notch, halt if frozen"]
  O --> SA["SeatAuction: minimum rent (ARR) by notch"]
```

## 3. Web API layers

Clean Architecture: dependencies point inward. Use cases depend only on ports, so tests swap in in-memory fakes.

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

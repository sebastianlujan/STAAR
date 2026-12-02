# STARR architecture

STARR (Stack on ARRs) runs curated baskets of Robinhood Stock Tokens on Uniswap v4, on Robinhood Chain (4663).

- **Curators** create baskets through `StarrBasketFactory`. Each basket is an ownerless ERC-20 (`StarrBasketVault`) backed in kind by fixed units of each stock token. A rebalance is a new basket version that names its predecessor ([ADR 0011](adr/0011-rebalancing-by-versions.md)).
- **Seat holders** bid rent for a basket's fee-rights seat (`StarrSeatAuction`). During a term the LP fee is zero, and the hook's `afterSwap`, with `afterSwapReturnDelta`, mints the whole grade fee as ERC-6909 claims to the seat holder; `drip()` donates the rent to in-range LPs. With no seat holder, LPs earn the grade fee directly.
- **The minimum rent** is the Adjusted Risk Rent (ARR). It rises with the basket's risk grade, like the fee. `sim/lvr.py` calibrates both from an LVR study into `params.json`.

Design rules:

- Uniswap v4 is used as deployed. STARR adds contracts, each with one job.
- Immutable singletons keyed by basket, after Morpho Blue and the v4 PoolManager: one oracle, one hook and one seat auction for every basket, and a factory that deploys only basket tokens. No proxies and no owner after deploy; new rules ship as new versions ([ADR 0010](adr/0010-modular-singletons.md)).
- The hook stays thin. Risk is computed off the swap path; the hook only reads a stored grade.
- Inputs are verified, not trusted. Chainlink round hints are checked on-chain. A fundamentals reporter, trusted to move a grade by at most one notch, is planned, not built.
- It fails closed: an unset grade, a frozen leg or a grade not poked for 25h (73h Sat to Mon) halts swaps and bids; LP exits still work.

Legend: green nodes are built; amber nodes are built for one pool and become singletons keyed by basket in #106; dashed nodes are planned. Uniswap, Chainlink, anvil and the stock tokens come from others. The keeper runs as `contracts/script/Keeper.s.sol` (one-shot) and as the scheduled service in `infra/keeper`. Planned, not built: the web API and the reporter. Until #85 the deploy script grades a fixed basket and trades a SPY/USDG stand-in pool.

## 1. System

```mermaid
flowchart LR
  subgraph Actors
    C[Curator]; H[Basket holder]; T[Trader]; M[Seat holder]; LP[LP]; R[Reporter]; K["Keeper (planned) / anyone"]; W[Reviewer wallet]
  end
  subgraph Web["web/ - Next.js API (planned)"]
    A1["GET /api/feeds/:feed/hints"]; A2["GET /api/baskets/:basket/risk"]
  end
  subgraph Offline["sim/ - Python"]
    S["lvr.py: LVR calibration"] -->|params.json| DP[Deploy script]
  end
  subgraph Ops["ops/fork"]
    FS["Fork server: app, RPC allowlist, faucet, config"] --> AN["anvil fork, chain id 466399"]
  end
  subgraph Chain["Robinhood Chain 4663"]
    UR[UniversalRouter]; PM["PoolManager (Uniswap v4)"]
    F[BasketFactory]; V["BasketVault, one per basket"]
    HK["StarrHook, one for every basket"]; SA["SeatAuction, keyed by basket"]
    RO[StarrRiskOracle]; CL[Chainlink feeds]; ST[Stock tokens]
  end
  C -->|createBasket with predecessor| F -->|CREATE2| V
  F -->|checks legs| RO
  H -->|mint / redeem in kind| V --> ST
  T --> UR --> PM -->|beforeInitialize / beforeSwap / afterSwap| HK
  HK -->|isBasket| F
  HK -->|riskOf| RO
  HK -->|"manager(basket)"| SA
  HK -->|fee claims, seated| M
  M -->|bid rent, claimFees| SA -->|"drip: donate rent"| PM -->|rent, or the fee when unseated| LP
  SA -->|riskOf| RO
  R -.->|shares, debt| RO
  RO -->|getRoundData| CL
  RO -->|paused, oraclePaused| ST
  K -.-> A1 -->|getRoundData| CL
  K -->|sample with hints, poke| RO
  A2 -->|riskOf| RO
  DP -->|deploys with params| RO
  W --> FS
  AN -.->|forks| Chain
  classDef now fill:#d1fae5,stroke:#059669
  classDef progress fill:#fef3c7,stroke:#d97706
  classDef planned stroke-dasharray:5 5
  class RO,F,V,DP,S,FS now
  class HK,SA progress
  class R,A1,A2 planned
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
  O --> HK["Hook: fee by notch, halt if frozen"]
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

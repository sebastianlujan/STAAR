# Architecture decision records

This directory records the significant architecture decisions behind STARR, one file per decision. Each record states its status, date and deciders, then the context, the decision, the options considered with their trade-offs, the consequences and the follow-up actions. Records are numbered in order and are not rewritten once accepted: a changed decision gets a new record that supersedes the old one. The oracle math lives in [`docs/risk-oracle.md`](../risk-oracle.md) and the system overview in [`docs/architecture.md`](../architecture.md).

| # | Title | Status |
|---|---|---|
| [0001](0001-risk-model-single-index.md) | Single-index EWMA risk model with PRIIPs-inspired bands | Accepted |
| [0002](0002-distance-to-default-notch.md) | Distance-to-default notch from a trusted reporter | Accepted |
| [0003](0003-verified-hint-sampling.md) | Daily grid sampling with verified round hints | Accepted |
| [0004](0004-contracts-tooling.md) | Contracts tooling and compiler pinning | Accepted |
| [0005](0005-web-clean-architecture.md) | Web API with Clean Architecture and a manual composition root | Accepted |
| [0006](0006-delivery-workflow.md) | Delivery workflow | Accepted |
| [0007](0007-hook-fee-policy.md) | Hook fee policy | Accepted |
| [0008](0008-seat-auction-rent.md) | Seat auction with adjusted risk rent | Accepted |
| [0009](0009-web-frontend.md) | Web frontend, landing and app | Accepted |
| [0010](0010-modular-singletons.md) | Modular singletons, a token-only factory, no upgradeability | Accepted |
| [0011](0011-rebalancing-by-versions.md) | Rebalancing by versioned baskets | Accepted |
| [0012](0012-keeper-infrastructure.md) | A standalone TypeScript keeper with mirrored feeds on the testnet | Accepted |
| [0013](0013-live-product-hero.md) | A live product hero instead of a 3D scene | Accepted |
| [0014](0014-lvr-priced-seat-floor.md) | LVR-priced seat floor | Accepted |

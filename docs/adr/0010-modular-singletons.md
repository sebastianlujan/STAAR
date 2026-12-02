# ADR-0010: Modular singletons, a token-only factory, no upgradeability

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

The first STARR deployment binds one hook, one seat auction and one pool to one basket ([ADR 0007](0007-hook-fee-policy.md), [ADR 0008](0008-seat-auction-rent.md)). Many baskets need a layout where adding a basket deploys no new hook or seat, and where the promise "no owner after deploy, nobody can change the fees" still holds. A Uniswap v4 currency must be an ERC-20 (or native), so every basket must be its own token. Two audited designs solve the same shape:

- **Morpho Blue** keeps every market in one immutable contract, `mapping(Id => Market)` with `Id = keccak256(MarketParams)`, and a permissionless `createMarket` gated by owner-enabled IRMs and LLTVs. It has no proxy or upgrade path. MetaMorpho's factory deploys each vault token with `new MetaMorphoV1_1{salt}(...)` and records `isMetaMorpho[vault]`.
- **The v4 `PoolManager`** is one immutable singleton for every pool, with a permissionless `initialize` that is `noDelegateCall`.

## Decision

- **Immutable singletons keyed by basket.**
  - `StarrRiskOracle`, already keyed by basket (`riskOf(basket)`). Its owner registers the legs and locks the registry at deploy, the role Morpho Blue's owner plays for IRMs and LLTVs.
  - One `StarrHook` for every basket pool. The basket is `key.currency0`, and its pool key is derived from it: the basket, USDG, the dynamic-fee flag, the configured tick spacing and the hook, so each basket has exactly one STARR pool per hook version.
  - One `StarrSeatAuction` keyed by basket, deployed by the hook's constructor: `bid(basket, amount)`, `settle(basket)`, `drip(basket)` and `manager(basket)`; refunds and `claimFees` stay global ([#106](https://github.com/sebastianlujan/STAAR/issues/106)). Only the hook may call `accrue(basket)`, which pays a basket's accrued rent before each swap and liquidity change on that basket's pool ([#209](https://github.com/sebastianlujan/STAAR/issues/209)).
- **A token-only factory.** `StarrBasketFactory` deploys only the ERC-20 basket (`StarrBasketVault`) with CREATE2 and records it in an `isBasket` registry, the same reason MetaMorpho needs a factory ([#84](https://github.com/sebastianlujan/STAAR/issues/84)). Every leg must be registered in the oracle, and the basket must sort below USDG so it is always currency0.
- **Permissionless pools, checked at initialization.** Anyone can create a basket's pool through `PoolManager.initialize`. The hook's `beforeInitialize` accepts only a factory basket as currency0, USDG as currency1, the configured tick spacing, the dynamic fee and an initial price within 1% of the basket's NAV from fresh, positive Chainlink answers, so nobody can open a pool at a griefing price. The band does not anchor an empty pool: until liquidity is added, a swap can move its price, so LPs compare the pool price with NAV before adding (security review #93, L-1). This replaces the one-pool binding in ADR 0007.
- **The fee-rights seat is per basket.** A basket's seat holder earns that pool's whole grade fee and its LPs earn the rent ([#82](https://github.com/sebastianlujan/STAAR/issues/82), ADRs 0007 and 0008); the hook reads `manager(basket)`. One basket's state and fees never affect another's.
- **No upgradeability; evolution by versions.** The hook, the seat and the factory have no proxy, owner or setter. New rules ship as new singletons, and baskets migrate through the predecessor link ([ADR 0011](0011-rebalancing-by-versions.md)).
- **Calibrated parameters.** The fee schedule and rent floors come from the LVR study in `sim/` ([#24](https://github.com/sebastianlujan/STAAR/issues/24)), written to `sim/out/params.json` and read by the deploy script. They replace the placeholders of ADRs 0007 and 0008 and are immutable once deployed.
- **Fork serving.** Reviewers use STARR on an anvil fork of Robinhood Chain behind `ops/fork`:
  - Chain id 466399, so signatures made on the fork cannot replay on mainnet (4663); 46630 is the Robinhood testnet.
  - The RPC allowlist passes reads and what a wallet needs to sign locally and broadcast; signing, `anvil_*`, `evm_*`, `debug_*`, `trace_*`, `txpool_*` and `eth_getLogs` never reach anvil.
  - A faucet sends test ETH, USDG and leg tokens, rate-limited per address and per client IP.
  - The fork comes from a keyless archive RPC and is rebuilt daily ([#89](https://github.com/sebastianlujan/STAAR/issues/89)): fork feeds are static, so grades freeze 25 hours after the last market update.

## Options Considered

| Dimension | Per-basket hook and seat from a factory | Singleton without a factory | Upgradeable core (OpenZeppelin proxies) | Immutable singletons, token-only factory (chosen) |
|---|---|---|---|---|
| Contracts per basket | Basket, mined hook, seat | n/a | Basket | Basket |
| Basket is a v4 currency | Yes | No | Yes | Yes |
| Admin key | None | None | Upgrade key over every swap's fee | None |
| Rule changes | New factory, redeploy per basket | n/a | In place | New version, opt-in migration |
| App and keeper track | N hooks and N seats | n/a | One hook, one seat | One hook, one seat, the registry |

- **Per-basket hook and seat deployed by a factory.** Pros: baskets are isolated by address; close to the current one-pool code. Cons: a hook address with the right permission bits must be mined for every basket; N seat contracts; more addresses for the app and the keeper.
- **A singleton without a factory.** Impossible: v4 currencies must be ERC-20s, so each basket must be its own token contract.
- **Upgradeable core with OpenZeppelin proxies.** Pros: fixes and tuning in place. Cons: the hook uses `afterSwapReturnDelta`, rated high risk by Uniswap's own hook security guide, so an upgrade key could redirect the fee of every swap; it breaks the "no owner after deploy, nobody can change the fees" promise; Morpho Blue and v4 are immutable by design.
- **Immutable singletons with a token-only factory.** Pros: one hook and one seat for every basket; permissionless baskets and pools; no admin key; the same shape as two audited protocols. Cons: one bug reaches every basket and is fixed only by a new version; keyed state needs tests that baskets never interfere.

## Trade-off Analysis

Singletons concentrate risk: a bug reaches every basket, where per-basket deployments would contain it. In exchange there is one address set to audit, no hook mining per basket and no admin key. Immutability gives up in-place fixes; versions recover them at the cost of a migration that each holder chooses. Permissionless pool creation would let anyone open a pool at a bad price; the NAV check at initialization closes that for one oracle-priced computation per pool.

## Consequences

- Easier: a new basket is one `createBasket` and one `initialize`; the app and the keeper read one hook, one seat and the factory registry.
- Harder: every basket shares one fee schedule, tick spacing and rent-floor table; the legs are fixed once the oracle is locked, so a new leg needs a new oracle and a new version; an oracle outage halts every basket at once.
- Revisit: per-basket parameters, as a new hook version, if one schedule does not fit every basket.

## Action Items

1. [x] Create basket tokens with an `isBasket` registry and a predecessor link ([#108](https://github.com/sebastianlujan/STAAR/pull/108)).
2. [x] Calibrate the fees and rent floors and read them in the deploy script ([#139](https://github.com/sebastianlujan/STAAR/pull/139)).
3. [ ] Serve every basket pool from one hook and one seat keyed by basket, with the NAV check at initialization and two baskets tested side by side ([#106](https://github.com/sebastianlujan/STAAR/issues/106)).
4. [ ] Launch the first basket through the factory at NAV ([#85](https://github.com/sebastianlujan/STAAR/issues/85)).
5. [ ] Rebuild the fork in one command with a real-router smoke run, daily on weekdays ([#89](https://github.com/sebastianlujan/STAAR/issues/89)).

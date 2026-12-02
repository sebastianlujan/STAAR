# ADR-0011: Rebalancing by versioned baskets

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

A curator must be able to change a basket's composition: add or drop a leg, or change units. `StarrBasketVault` fixes the units of every leg per share at construction and has no owner ([#83](https://github.com/sebastianlujan/STAAR/issues/83)), so a share always redeems for the same tokens and the grade measures exactly what the pool trades. The factory records an optional `predecessor` for every basket ([#84](https://github.com/sebastianlujan/STAAR/issues/84)). A rebalance must not bring back an admin who can change what holders own ([ADR 0010](0010-modular-singletons.md)).

## Decision

- Baskets are immutable: fixed units per share, no owner, no setter.
- A curator rebalances by creating a new basket through the factory with `predecessor` set to the old one. The new version gets its own pool, seat and grade in the singletons.
- Holders migrate when they choose: redeem the old basket in kind and mint the new one, or sell in one pool and buy in the other. A migration zap is deferred.
- The app shows the version diff from `predecessorOf` and `legs()`: legs and units added, removed and changed.

## Options Considered

| Dimension | Curator rebalance inside the vault | Dutch-auction rebalance of the legs | Versioned baskets (chosen) |
|---|---|---|---|
| Control over holdings | Curator changes what holders own | Trigger and auction rules | None |
| Holder consent | None | None | Opt-in per holder |
| Trust | Curator | A trusted trigger | None |
| Liquidity and seat | Kept in one pool | Kept in one pool | Per version |

- **Curator-controlled rebalance inside the vault.** Pros: one token keeps its pool, seat and liquidity. Cons: an admin who can change what holders own; the grade history mixes compositions.
- **Dutch-auction rebalance of the vault's legs (deferred).** Pros: no discretionary trades; the market prices the swap. Cons: needs a trusted trigger and auction mechanics in the vault; holders still cannot refuse a change.
- **Versioned baskets (chosen).** Pros: vaults stay ownerless; every composition change is opt-in for holders; each version has its own grade. Cons: liquidity and seats split across versions; migration costs gas.

## Trade-off Analysis

Versions trade liquidity continuity for holder consent and no admin key. An auction could keep one pool without a discretionary curator, but its trigger would be a trusted role, which ADRs 0007, 0008 and 0010 avoid. A zap can later cut migration to one transaction without changing the vaults.

## Consequences

- Easier: what a share redeems for never changes; each version's grade measures exactly its composition; there is no rebalance key to secure.
- Harder: liquidity and seats are per version, so a new version starts with an empty pool and no seat holder; migration costs gas and two swaps, or an in-kind redeem and mint; the predecessor link is the creator's claim, not proof, so the app must not present a version as endorsed by its predecessor's creator.
- Revisit: a migration zap; a Dutch-auction rebalance if fragmentation costs more than a trusted trigger.

## Action Items

1. [x] Record the predecessor link in the factory: zero or an existing basket ([#108](https://github.com/sebastianlujan/STAAR/pull/108)).
2. [ ] Show the version diff (legs and units added, removed and changed) in the app.
3. [ ] Add a migration zap (deferred).

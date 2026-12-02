# ADR-0009: Web frontend, landing and app

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

The web package is a read-only grade card on chain 4663. STARR needs a public landing page and an app (markets, basket pages, earn, curate, observatory) that works against the local fork, which allows no `eth_getLogs` and exposes `/rpc`, `/config.json` and `/faucet` on one origin, and that stays honest about everything not built yet. The design artifacts are linked below. [ADR 0005](0005-web-clean-architecture.md) fixed the layers and the manual composition root; this record extends them to a UI. Epic [#109](https://github.com/sebastianlujan/STAAR/issues/109), work unit [#110](https://github.com/sebastianlujan/STAAR/issues/110).

## Decision

This supersedes only the line "the create-next-app pages, CSS and `public/` are removed" in ADR 0005; the rest of 0005 stands.

- **One Next.js 16 App Router app** serves the landing page (statically prerendered, lazy client islands) and the app. Layers are `domain` (pure BigInt WAD math), `application` (ports and use cases), `infrastructure` (adapters) and `interface` (composition, containers, UI), with thin routes in `src/app`. The composition root stays manual, but it runs in the browser (`compose()` in one React context, with a `dispose()`), not on `globalThis`, because live data is client polling and no route handlers are added.
- **Three adapter sets behind the same ports:** fork, demo (seeded PRNG) and preview. Every Coming soon state comes from a port's `capability(feature)` (`unavailable`, `preview` or `live`), so enabling a feature is an adapter change. Fork is chosen only when `/config.json` is complete, its `rpc` is same-origin and `eth_chainId` matches; there is no silent mid-session fallback.
- **Same-origin Next rewrites** forward `/rpc`, `/config.json` and `/faucet` to `ops/fork`, so the CSP keeps `connect-src 'self' blob:` (`blob:` for the GLB's embedded textures). History walks Chainlink `getRoundData` back at one block instead of `eth_getLogs`. State the contracts do not expose (stored grade, pending upgrade, seat rent) is read through allowlisted `eth_getStorageAt`, with slot numbers from `forge inspect`. This is a recorded exception to the "reads go through `eth_call`" rule of [docs/frontend.md](../frontend.md). Each read is checked against `riskOf` and `term()` at the same block by implication, not equality, because `riskOf` also reports a stale grade as frozen. A mismatch yields `null`, so slot drift degrades safely.
- **Honesty labels:** DEMO DATA for seeded numbers, Illustrative for assumed inputs, Placeholder for uncalibrated fees and rent floors. A data-source badge is global.
- **One grade fee per swap.** Unseated, it goes to LPs; seated, the LP fee is zero and the seat holder earns the whole grade fee as ERC-6909 claims ([ADR 0007](0007-hook-fee-policy.md), [ADR 0008](0008-seat-auction-rent.md)). The UI has no manager-fee row.
- **Stack:** plain three.js with a Blender-authored GLB and a poster fallback, GSAP for motion, lightweight-charts for price charts, CSS Modules with design tokens, `zod/mini` at boundaries, bare viem with hand-written ABIs, and a static CSP.

## Options Considered

| Dimension | Vanilla prototype | Next.js (chosen) |
|---|---|---|
| Shared code with the grade card and ADR 0005 layers | None | Yes |
| Server-side rewrites for same-origin fork access | Static server only | Native |
| Landing prerender | Manual | Native |

| Dimension | Plain three | react-three-fiber (R3F) |
|---|---|---|
| Landing bundle | three only | three, React reconciler and R3F |
| Control of load, pause and dispose | Direct | Through the React tree |

| Dimension | lightweight-charts (chosen) | uPlot | visx or d3 | ECharts |
|---|---|---|---|---|
| Finance time series | Built in | Generic | Build it | Generic |
| Size | Small | Smallest | Per module | Large |
| Step lines and crosshair | Yes | Manual | Manual | Yes |

| Dimension | wagmi | Bare viem (chosen) |
|---|---|---|
| Dependencies | wagmi, TanStack Query, connectors | viem |
| Reads at P0 | Same | Same |
| Wallet at P1 | Hooks | `custom(window.ethereum)` in composition |

- **Vanilla prototype.** Pros: no build. Cons: it shares nothing with the typed layers and cannot rewrite requests to the fork.
- **react-three-fiber.** Pros: declarative scene. Cons: the scene is one canvas driven by a baked animation clip, so the reconciler adds bundle and indirection for no benefit.
- **uPlot, visx or d3, ECharts.** Pros: smaller or more flexible. Cons: finance series, step lines and crosshairs would be built by hand, or the bundle grows.
- **wagmi.** Pros: wallet hooks. Cons: it is not needed for read-only P0, and the P1 wallet is one `custom` transport.

## Trade-off Analysis

Client-side composition keeps the landing static and the demo path free of viem, at the cost of no server-side data and a hydration step before the badge settles. Storage reads couple the app to contract layout, which the cross-check contains; contract views for risk and rent state would remove it. The static CSP keeps `'unsafe-inline'` because nonces would force dynamic rendering of the landing.

## Consequences

- Easier: later features (long and short trading, add and remove liquidity, seat writes, keeper actions) flip a capability inside one adapter; demo and fork share every view.
- Harder: hand-written ABIs and slot numbers must be kept in sync with the contracts (selector and cross-check tests guard them), and the GLB needs a Blender build step.
- Limits on the fork: grade history (change markers, paused periods, the fee step line) shows Coming soon because there are no logs, and the upgrade delay is not readable on chain (`params()` is not implemented), so the pending upgrade is labelled "after about 5 days (estimate)".
- Revisit: an indexer for grade history, contract state views to replace storage reads, and a nonce CSP if the landing goes dynamic.

## Action Items

1. [ ] Scaffold `@starr/web`, with the architecture test and the CI job for it ([#109](https://github.com/sebastianlujan/STAAR/issues/109)).
2. [ ] Build the demo and fork adapters behind the ports, with the capability matrix.
3. [ ] Add the Short preview adapter against the requirements in [#111](https://github.com/sebastianlujan/STAAR/issues/111).
4. [ ] Pin each dependency at least 7 days after publication.

## Design artifacts

- [Cover](https://www.figma.com/design/7atjMu8b9O9q7O1WPpd3wu/?node-id=4008-2)
- [Design system](https://www.figma.com/design/7atjMu8b9O9q7O1WPpd3wu/?node-id=4003-4)
- [HLD](https://www.figma.com/design/7atjMu8b9O9q7O1WPpd3wu/?node-id=4003-6)
- [LLD](https://www.figma.com/design/7atjMu8b9O9q7O1WPpd3wu/?node-id=4003-7)

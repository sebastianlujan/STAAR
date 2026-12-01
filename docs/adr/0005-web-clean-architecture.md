# ADR-0005: Web API with Clean Architecture and a manual composition root

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

Keepers need round hints for `sample()`, served by `GET /api/feeds/[feed]/hints`; a basket risk route comes later. The logic must be testable without an RPC, the endpoint must not let callers abuse the RPC, and it has to run on Next.js 16 with Turbopack.

## Decision

- Use Next.js 16 route handlers only; the create-next-app pages, CSS and `public/` are removed.
- Layer the code with dependencies pointing inward: `domain` (pure grid-day and round-id math), `application` (the `PriceFeedRepository` port and the `ComputeRoundHints` use case), `infrastructure` (viem repository, chain config, ABIs) and `interface/http` (container, schemas, cache helper).
- Wire everything in a manual composition root: `container()` builds the viem client, repository and use case once and keeps them on `globalThis`, which survives dev hot reloads.
- Validate with zod at the boundary: checksummed, allowlisted feed addresses; ranges of at most 200 days; final days only. Invalid input returns 400 with `z.flattenError`.
- Test use cases with vitest and in-memory fakes of the ports.

## Options Considered

| Dimension | DI container (tsyringe, inversify, awilix) | Standalone backend | Manual root in Next.js (chosen) |
|---|---|---|---|
| Extra dependencies | Container, often reflect-metadata | Server framework and hosting | None |
| Turbopack fit | Decorators unreliable (tsyringe, inversify) | Not applicable | Native |
| Deploy targets | One | Two | One |
| Testability | Good | Good | Good, through ports |

- **DI container.** Pros: automatic wiring and lifetimes. Cons: tsyringe and inversify rely on decorator metadata that Turbopack does not reliably support; awilix avoids decorators but adds a dependency and string-keyed lookup for a graph of three objects.
- **Standalone backend.** Pros: independent of Next.js and suited to long-running processes. Cons: a second service, CI job and deploy target, when nothing needs a long-running server.
- **Manual composition root.** Pros: no dependencies, explicit wiring in one file, and Next.js caching (`'use cache'`, `cacheLife('max')`) for final-day hints, which never change. Cons: wiring is maintained by hand and grows with the graph; the code is tied to the Next.js runtime.

## Trade-off Analysis

The object graph is small (client, repository, use case), so a container adds indirection and a dependency without benefit. The use cases are testable because of the ports, not because of a container.

## Consequences

- Easier: use cases are tested without an RPC; replacing viem or the chain touches only `infrastructure` and the container.
- Harder: route handlers must stay thin, and each new use case needs manual wiring.
- Revisit: a container if the graph grows beyond a handful of use cases; a standalone service if the keeper needs a shared long-running process.

## Action Items

1. [ ] Scaffold `web/` (Next.js 16.4.6, TypeScript 6.0.3, vitest) with its CI job.
2. [ ] Implement `ComputeRoundHints` and the hints route, with search edge-case tests and 400 responses.

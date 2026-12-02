# @starr/web

Next.js 16 landing and app for STARR. `grade-card/` is the standalone read-only grade card and stays dependency-free.

## Commands

Run from the repository root.

- `pnpm install`
- `pnpm --filter @starr/web dev`
- `pnpm --filter @starr/web build`
- `pnpm --filter @starr/web test`
- `pnpm test:web` runs the grade-card and `ops/fork` node tests.

## Layout

`src/app` holds thin routes. Domain, application, infrastructure and interface layers follow ADR-0005 and are added slice by slice.

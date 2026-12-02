# ADR-0004: Contracts tooling and compiler pinning

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

The contracts must build identically on a laptop and in CI, inside a pnpm workspace. Uniswap v4 core, periphery and hooks-public are consumed from GitHub; `HookMiner` lives in v4-hooks-public, and the security base for hooks is OpenZeppelin's audited Uniswap Hooks `BaseHook`. v4-core's `PoolManager.sol` pins `pragma solidity 0.8.26` exactly, while hook tests need a real PoolManager and the rest of the code targets a newer compiler. The house convention is the Wonderland Foundry boilerplate.

## Decision

- Follow Wonderland conventions: its Foundry profiles and `[fmt]` block, solhint-wonderland, lintspec NatSpec checks, bulloak test trees, `_`-prefixed parameters, contract-prefixed errors, and events, errors and structs in interfaces.
- Install v4-core, v4-periphery, v4-hooks-public and `@openzeppelin/uniswap-hooks` through pnpm GitHub refs pinned by commit SHA; forge-std and solady are pinned by tag. Foundry reads them from `node_modules`.
- `StarrHook` extends OpenZeppelin's `BaseHook` from uniswap-hooks commit `a5f8319`, byte-identical to npm 1.1.1 (the audited 1.1.0 code with import paths changed). Pin by SHA only: the `v1.1.1` git tag points at different code. Its registry v4-core and v4-periphery dependencies are installed but never compiled, because the `@uniswap/v4-core/` remapping resolves its imports to our pinned copy. v4-hooks-public stays for `HookMiner`.
- Pin solc 0.8.39 in the default profile (`evm_version = 'cancun'`, `bytecode_hash = 'none'`).
- Add a `[profile.v4]` (solc 0.8.26, `via_ir`, `out-v4`) that builds only `PoolManager.sol`. Tests load that artifact with `deployCode`, and CI runs the build step.

## Options Considered

| Dimension | Git submodules | Soldeer | Unpinned solc, auto-detect | pnpm SHAs, pinned solc, v4 profile (chosen) |
|---|---|---|---|---|
| Reproducibility | SHA-pinned | Version-pinned | Compiler varies with the import graph | SHA- and compiler-pinned |
| Extra tooling | Submodule steps | A second package manager | None | None beyond pnpm |
| PoolManager 0.8.26 | Not addressed | Not addressed | Mixed versions in one build | Isolated artifact |
| Wonderland fit | No | No | — | Yes |

- **Git submodules.** Pros: Foundry's default, no Node needed. Cons: recursive clones and pointer drift; a second dependency mechanism beside pnpm.
- **Soldeer.** Pros: Foundry-native and versioned. Cons: another package manager in a workspace that already runs pnpm for web, lint and commit tooling.
- **Unpinned solc with auto-detect.** Pros: PoolManager compiles beside our code. Cons: forge may compile the hook and oracle twice under different versions in tests; compiler choice becomes nondeterministic, and artifacts become versioned.
- **Chosen.** Pros: one `pnpm install --frozen-lockfile` for every package, a deterministic compiler, and a real PoolManager in unit tests without an RPC. Cons: SHA bumps are manual; a second profile and artifact path to maintain.

## Trade-off Analysis

Determinism wins over convenience. PoolManager's exact pragma is isolated in a test artifact rather than forcing all code onto 0.8.26 or letting forge mix compilers. A global 0.8.26 pin would downgrade everything, and building PoolManager on the legacy pipeline at 10,000 optimizer runs risks failing the EIP-170 check in `forge build --sizes`.

## Consequences

- Easier: identical builds locally and in CI; a dependency bump is a reviewed `package.json` diff.
- Harder: tests depend on `out-v4` and `fs_permissions`, and contributors must run `build:v4` before hook tests.
- Revisit: drop `[profile.v4]` if v4-core relaxes its pragma; if CI cannot build it, run hook tests on a fork only.

## Action Items

1. [x] Add `[profile.v4]`, the `build:v4` script, `fs_permissions` for `./out-v4`, the `.gitignore` entry and the CI step ([#27](https://github.com/sebastianlujan/STAAR/pull/27)).
2. [x] Correct the `foundry.toml` comment that says to drop the 0.8.39 pin ([#27](https://github.com/sebastianlujan/STAAR/pull/27)).

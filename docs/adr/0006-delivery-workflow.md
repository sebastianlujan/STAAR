# ADR-0006: Delivery workflow

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

One maintainer delivers the project in many small units before the hookathon deadline (December 3, 2026), and the contracts will later hold value. Each change must be small enough for a reviewer and an audit tool to examine, traceable to an issue, and revertable on its own.

## Decision

- Gitflow: `main` holds releases, `develop` is the integration branch and PR target, and work happens on `feature/<slug>` (chained PRs share `feature/<stem>-<slice>`; the issue is linked from the PR body, not the branch name), with `release/*` and `hotfix/*` as needed. Merging a release into `main` needs the maintainer's explicit approval.
- Every unit goes issue → PR (`Closes #n`, test evidence, line count) → green CI → squash merge into `develop`.
- Commits follow Conventional Commits, checked by commitlint in CI.
- At most 400 changed lines per PR and per commit. Generated lockfiles (`pnpm-lock.yaml`, `uv.lock`, `foundry.lock`) do not count. The CI `size` job enforces both limits.
- No AI attribution in commits, PRs or issues.
- Solidity PRs run the pashov solidity-auditor and the ethskills checks (standards, testing, security, addresses) before merge; PRs that touch Uniswap v4 also run v4-security-foundations.

## Options Considered

| Dimension | Trunk-based, direct pushes | GitHub flow, no size limit | Gitflow with a 400-line budget (chosen) |
|---|---|---|---|
| Review size | None enforced | Unbounded | At most 400 lines |
| Release control | Every push ships | `main` always deployable | Releases gated into `main` |
| Ceremony | Low | Medium | High |
| Revert granularity | Per commit | Per PR | One squash commit per unit |

- **Trunk-based development.** Pros: fastest. Cons: no review gate, so auditor runs and CI evidence become optional.
- **GitHub flow without a budget.** Pros: simple branching. Cons: large PRs exceed what a reviewer or an audit tool can examine well, and releases are not separated from integration.
- **Gitflow with a budget.** Pros: small, auditable units; `develop` holds one revertable commit per unit; releases are deliberate. Cons: more PRs, and large features must be split into chained PRs.

## Trade-off Analysis

The budget costs ceremony and splitting effort. In exchange, every diff fits a reviewer's and an auditor's attention, CI proves the limit instead of trusting it, and any unit can be reverted with `git revert`.

## Consequences

- Easier: traceable history from issue to squash commit, small diffs for audit tools, and safe reverts.
- Harder: about 18 sequential PRs under deadline; features near the budget need splitting in advance.
- Revisit: the budget and the lockfile exclusion after the hookathon.

## Action Items

1. [x] Keep the `commits` and `size` CI jobs running on every PR to `develop` ([#2](https://github.com/sebastianlujan/STAAR/pull/2), `.github/workflows/ci.yml`).
2. [ ] Open `release/*` into `main` only after the maintainer's explicit approval.

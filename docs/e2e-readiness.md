# End-to-end readiness: what is left to use the hook outside the local fork

The hook, the keeper and the web app work end to end on the private local fork today: every user flow, including create basket, runs there, and the smoke run passes. Nothing runs on a public network yet. Testnet 46630 has all of its code paths but has never been broadcast. Nothing is hosted. Mainnet still needs an audit and its own keeper.

- **Sources:** [functional-gaps.md](functional-gaps.md) (written at `d77526a`), [testnet.md](testnet.md), [live.md](live.md), and the 31 commits merged after it (`d77526a..6b7c967`).
- **State checked on:** `origin/develop` at `6b7c967`, 2026-12-03. The local fork was redeployed from this commit on 2026-12-03 and its smoke run passed: mint, add and remove liquidity, swaps both ways at the expected fee, and redeem.
- **Related docs:** [functional-gaps.md](functional-gaps.md) holds the full gap register (G1 to G28). This report only updates its state and orders what is left.

## Summary

| Layer | Local fork | Testnet 46630 | Mainnet 4663 |
| --- | --- | --- | --- |
| [Blockchain](#1-blockchain) | Done | Partial: code ready, never broadcast, leg set undecided | To do: audit, broadcast, seed |
| [Backend](#2-backend-keeper-gateway-hosting) | Done | Partial: gateway and faucet built, keeper off, nothing hosted | To do: keeper for 4663, alerting |
| [Frontend](#3-frontend) | Done | Partial: works through the gateway, no public URL | To do: mainnet profile |

Shortest path to a public testnet: one owner decision, one operator deploy session, then hosting and alerting. See [Order](#order).

## Legend

| State | Meaning |
| --- | --- |
| Done | Built and evidenced. |
| Partial | Part of the work exists; the rest is listed. |
| To do | Nothing exists. |
| Decide | Needs an owner decision. |
| To verify | Claimed but not proven. |

Evidence prefixes: `C/` is `contracts/`, `K/` is `infra/keeper/`, `F/` is `ops/fork/`, `W/` is `web/`, `GH/` is `.github/workflows/`.

## Closed since functional-gaps.md

| Gap | Closed by | Evidence |
| --- | --- | --- |
| G3: no 46630 periphery addresses | #398 | The testnet uses the mainnet periphery addresses through `Deploy._setPeriphery` ([testnet.md:11](testnet.md)), checked by `C/test/integration/TestnetPeriphery.t.sol` |
| G6 (testnet): deploy adds no liquidity | #399 | Seed step around NAV through the PositionManager |
| G8: Smoke not wired for 46630 | #403 | Smoke run for 46630 |
| G2: web only knows the fork server | #409 | `F/serve.mjs:15-16`: `STARR_MODE=testnet` makes the fork server a 46630 gateway with bounded `eth_getLogs` |
| G1: no testnet faucet | #410 | `F/serve.mjs:128`: a relayer mints `FaucetToken`; `F/serve.mjs:171` points users at Robinhood's faucet for gas ETH |
| G17: no create-basket UI | #411, #412, #413, #416 | `W/src/application/use-cases/createBasket.ts`, `W/src/interface/containers/CreateBasketContainer.tsx`, `W/e2e/create.spec.ts` |
| G23: no E2E tests | #400, #401, #414, #416 | `W/e2e/*.spec.ts` and `W/e2e/fork/1-trade.spec.ts` to `5-protocol.spec.ts` (the CI part is still open, see FE-3) |

## 1. Blockchain

Scope: contracts, deploy scripts, broadcasts and on-chain state. The contracts themselves (`StarrHook`, `StarrSeatAuction`, `StarrBasketVault`, `StarrRiskOracle`, `StarrBasketFactory`) are built and need no new features for end-to-end use.

| # | Task | State | Evidence |
| --- | --- | --- | --- |
| BC-1 | Decide the testnet leg set before the first broadcast. The registry locks at deploy, and the stand-ins register only the basket's own legs, so only TECH-style baskets can exist on testnet. | Decide | `C/script/Testnet.s.sol:72-75` deletes `listedTokens`, `listedFeeds` and `listedDdExempt` |
| BC-2 | Broadcast testnet: phase A (stand-ins), keeper mirror of 150 days, phase B (deploy), seed, smoke. Commit the real deployment files. | To do | Only `C/deployments/46630.example.json` and `K/deployments/46630.example.json` exist |
| BC-3 | Native ETH flows on testnet: WETH9 has no code on 46630, so anything that wraps ETH through the periphery fails. | Decide | [testnet.md:67](testnet.md) |
| BC-4 | Settle the immutable mainnet choices: the fee ladder, the 4 unreachable notches (G13), and whether the DD notch (#19) ships first. There is no setter after `lock()`. | Decide | functional-gaps G13, G14 |
| BC-5 | Professional audit of the hook, seat, vault, oracle and factory. | To do | functional-gaps G25 |
| BC-6 | Mainnet broadcast, about 21 catch-up runs until the grade unfreezes, then seed real liquidity around NAV. | To do | [live.md](live.md) runbook; functional-gaps G9, G6 |
| BC-7 | Run the fork integration tests in CI. CI runs only unit contracts. | To do | `GH/ci.yml:60` runs `forge test --match-contract Unit` |

## 2. Backend: keeper, gateway, hosting

Scope: everything off-chain that keeps the grade fresh and serves the app its config and RPC.

| # | Task | State | Evidence |
| --- | --- | --- | --- |
| BE-1 | Turn on the testnet keeper: set the `KEEPER_*` secrets and `KEEPER_ENABLED=true`, then tick until the 150-day window is sampled and `riskOf` reports `frozen == false`. | To do | `GH/keeper.yml:18` gates the job on `vars.KEEPER_ENABLED == 'true'` |
| BE-2 | Keeper alerting: a failed run must notify someone, plus a scheduled check that fails when a grade is older than 20h. Without it a silent keeper freezes swaps and bids after 25h. | To do | `rg -i 'retry\|alert\|notify\|health'` over `K/src` and `GH/keeper.yml` finds no match |
| BE-3 | Host the testnet gateway (`STARR_MODE=testnet` serve.mjs) on a small server with an archive RPC and the faucet relayer key. | To do | No deploy config: `fd` finds no `vercel.json`, `Dockerfile`, `fly.toml` or `render.yaml` |
| BE-4 | Faucet rate limits that survive a restart. | Partial | #410 writes grants to `STARR_FAUCET_STATE` before minting (`F/serve.mjs:24`); **To verify** whether functional-gaps G26 is fully closed |
| BE-5 | Mainnet keeper: the keeper service accepts chain 46630 only. Either extend it to 4663 without the mirror step, or host the `Keeper.s.sol` crontab with alerting. | To do | `K/src/infrastructure/config.ts:33` has `chainId: z.literal(46630)` |
| BE-6 | History: there is no indexer, so there is no trade or grade history and LP token ids live in `localStorage`. The testnet gateway allows bounded `eth_getLogs`; mainnet still needs a decision. | Decide | functional-gaps G19; `F/serve.mjs:15` |
| BE-7 | Operator runbook: keeper health, a frozen grade, a dead feed, and redeploying (there is no pause or admin). | To do | functional-gaps G28 |
| BE-8 | Local operator setup: the fork needs `STARR_FORK_URL` set to an archive RPC. Without it, it falls back to drpc and the demo deploy fails with "Unknown state". Worktrees have no `.env` of their own. | Partial | `F/up.mjs:12` defaults to `https://robinhood.drpc.org`; reproduced on 2026-12-03 |

## 3. Frontend

Scope: the Next.js app under `web/`. It reads the chain directly; there is no API layer.

| # | Task | State | Evidence |
| --- | --- | --- | --- |
| FE-1 | Host the web build with `STARR_FORK_ORIGIN` pointing at the hosted gateway (BE-3) and publish one public URL. | To do | Same evidence as BE-3 |
| FE-2 | Testnet E2E against the public URL: connect a test wallet, use the faucet, swap, mint and redeem, add and remove liquidity, bid. | To do | Specs exist for the fork only (`W/e2e/fork/`) |
| FE-3 | Run Playwright in CI. | To do | `rg 'playwright\|test:e2e' GH/` finds no match |
| FE-4 | Explorer links for transactions and `wallet_addEthereumChain`. | To do | functional-gaps G21 |
| FE-5 | Step list for approvals and swap, so a mid-plan revert says which step failed. | To do | functional-gaps G18 |
| FE-6 | Mainnet profile: no faucet, explorer links, risk disclaimers. | To do | functional-gaps section 5, task 8 |
| FE-7 | In flight: Long / Short tab (#426) and a visual polish pass (fonts, allocation ring, layout). Not needed for end-to-end use. | Partial | PR #426; branch `feature/app-visual-polish` |

## Risks

- **Locked registry.** BC-1 must be answered before BC-2. Choosing the leg set after the broadcast means redeploying everything and re-mirroring 150 days.
- **Keeper is a single point of failure.** Without BE-2, a stopped keeper silently freezes trading after 25h. The testnet mirror also depends on one immutable writer key (functional-gaps G12).
- **Archive RPC dependency.** The fork, the mirror backfill and the mainnet seed window all need an archive RPC. The public drpc endpoint failed reproducibly on 2026-12-03.
- **Security.** Unaudited (BC-5). An Alchemy key was pasted into a chat session on 2026-12-03 and is now in `.env`; rotate it. The value is not reproduced here.
- **No recovery path.** There is no pause or admin by design, so any on-chain bug after mainnet means a new deployment and a user migration.

## Order

1. BC-1: decide the testnet leg set (owner).
2. BC-2 and BE-1: broadcast testnet and start the keeper (operator session).
3. BE-2: keeper alerting.
4. BE-3 and FE-1: host the gateway and the web app. After this step a public user can do every flow on testnet.
5. FE-2 and FE-3: testnet E2E, and Playwright in CI.
6. BE-7, FE-4 and FE-5: runbook and UX hardening.
7. Mainnet: BC-4, then BC-5, then BE-5 and BC-7, then BC-6, then FE-6.

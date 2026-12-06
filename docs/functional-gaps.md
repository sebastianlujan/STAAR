# Functional gaps: what STARR still needs to work end to end

The contracts, the keeper and the web app's write paths are built and tested, and every user flow except creating a basket already works on the private local fork. Nothing runs on a public network yet: testnet 46630 has never been broadcast, the deploy leaves pools without liquidity, the web app can only talk to the fork server, and nothing is hosted.

- **Sources:** `docs/` (architecture, ADRs, `product/flows.md`, `testnet.md`, `live.md`, `frontend.md`), `SECURITY.md`, the READMEs, code under `contracts/`, `infra/keeper/`, `ops/fork/` and `web/src/`, epic #109 and the open issues (#19, #100, #111, #390).
- **State checked on:** `origin/develop` at `d77526a`, 2026-12-03. Forge, the keeper and the web tests were **not** run for this report.
- **Not checked here:** the stale `docs/prompts/` and the old product map are not on `develop`. This report relies on code over docs throughout.
- **Related docs:** [testnet.md](testnet.md) and [live.md](live.md) for the deploy runbooks, and [product/flows.md](product/flows.md) for the screens.

## 1. Summary verdict

| Question | Answer |
| --- | --- |
| Functional on the local fork? | **Yes, for 6 of 7 user capabilities.** Create basket has no UI. |
| Functional on testnet 46630? | **No.** There is no deployment, no seeded liquidity, no testnet periphery addresses, no web gateway or faucet for 46630, and no public URL. |
| Functional on mainnet 4663? | **No.** Only dry runs exist, the code is unaudited, and there is no hosted mainnet keeper or seed liquidity. |
| Distance to a working testnet | About 12 PRs of at most 400 lines each, plus one operator deploy session ([section 4](#4-path-to-a-working-testnet)). |
| Biggest single risk | The oracle registry locks at deploy ([SECURITY.md:9](../SECURITY.md)). The testnet leg set, the fee ladder and the notch range must therefore be settled **before** the first broadcast. |

## 2. Capability by layer

The legend follows the gap-report states. **Done**: built and evidenced. **Partial**: some parts are missing (see the gap IDs). **To do**: nothing exists. **Decide**: needs an owner decision. **n/a**: the layer does not apply. Gap IDs `G#` point to the [gap register](#gap-register).

| Capability | Contract | Script/deploy | Keeper/ops | Web UI | Tests | Docs | Security | Hosting |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Get funds | Done (testnet `FaucetToken`) | Partial G5 | Partial G1 | Partial G1 | Done | Partial G1 | n/a (testnet) | To do G4 |
| Buy/sell basket with USDG | Done | Partial G5 G6 G3 | Partial G11 | Partial G2 G18 | Partial G23 G24 | Partial G27 | To do G25 | To do G4 |
| Mint/redeem in kind, claim owed | Done | Partial G5 | n/a | Done (fork) | Partial G23 | Partial G27 | To do G25 | To do G4 |
| Add/remove liquidity, earn fees or rent | Done | Partial G6 G3 | Done (drip) | Partial G19 G22 | Partial G23 | Done | To do G25 | To do G4 |
| Seat: bid, win, use, lose, claim, refund | Done | Partial G5 | Partial G10 | Done (fork) | Partial G24 | Partial G27 | To do G25 | To do G4 |
| Fresh grade and correct freeze, kept by keeper | Partial G13 G14 | Partial G5 G9 | Partial G10 G11 G12 | Partial G20 | Partial G24 | Partial G27 | To do G25 | Partial (GitHub Actions, off) |
| Create a basket | Done (permissionless) | Partial G7 | Done (auto-discovered) | To do G17 | Partial G23 | Partial G27 | To do G25 | To do G4 |
| Operator: deploy, monitor, recover | Decide G15 | Partial G5 G8 G9 | To do G11 | n/a | Partial G24 | To do G28 | To do G25 | To do G4 |

## 3. Blockers in order

Each row blocks the ones after it. The last column says which network it blocks.

| # | Gap | Why it blocks | Severity | Network |
| --- | --- | --- | --- | --- |
| 1 | G3: no 46630 periphery addresses | The web config schema requires PositionManager, UniversalRouter, V4Quoter and StateView, and LPs need a PositionManager. None is recorded for 46630. | blocker | testnet |
| 2 | G7: testnet leg set is TECH only | The registry locks at deploy, so the set of legs must be chosen before phase A. Picking it later means redeploying. | blocker (decision) | testnet |
| 3 | G5: testnet never broadcast | No contracts, no committed `deployments/46630.json`, and the keeper workflow is off. | blocker | testnet |
| 4 | G6: deploy adds no liquidity | `_deploy` initializes the pool at NAV and stops. Swaps have nothing to trade against, and an empty pool's price is unanchored. | blocker | both |
| 5 | G2: web app only knows the fork server | `/config.json`, `/rpc` and `/faucet` are rewritten to `STARR_FORK_ORIGIN`. When the config is missing or invalid, the app falls back to demo mode. | blocker | testnet |
| 6 | G1: no testnet faucet path | The web faucet posts to the fork server, which signs with an unlocked anvil account. `FaucetToken.mint` is public, but nothing calls it. | blocker | testnet |
| 7 | G4: no public hosting | The only public path is a manual `cloudflared` tunnel to a laptop. | blocker | both |
| 8 | G17: no create-basket UI | The capability exists only on-chain: it needs a mined salt, a pool initialized at NAV, a poke and liquidity. | major | both |
| 9 | G11: no alerting on the keeper | A silent keeper means a stale grade after 25h, and swaps and bids freeze. | major | both |
| 10 | G25: unaudited | AI-assisted reviews only ([SECURITY.md:46-52](../SECURITY.md)). | blocker | mainnet |
| 11 | G9: mainnet broadcast pending | The verifier URL is unconfirmed, and the catch-up takes about 21 runs on an archive RPC. | blocker | mainnet |
| 12 | G10: no mainnet keeper service | `infra/keeper` accepts only chain 46630. The mainnet keeper is an unhosted forge crontab. | blocker | mainnet |

## 4. Path to a working testnet

Each task is one PR of at most 400 changed lines, except the operator steps (marked **ops**), which ship as a small PR of deployment files. Do them in order; the dependencies are listed.

| # | Task | Closes | Depends on | Size |
| --- | --- | --- | --- | --- |
| 1 | **Decide and record the testnet registry.** Either keep the TECH legs only, or extend `Testnet._standIns` and the keeper `FEED_CATALOG` to the 19 legs the fork's five demo baskets use. Add `Unit` tests for the source list. | G7 | none | ~200 lines |
| 2 | **Record the 46630 periphery.** Find PositionManager, UniversalRouter, V4Quoter, StateView and Permit2 on Blockscout. Check their code and that they point at PoolManager `0x8366…0951`. Add them per chain to the deployment params, with a fork test that reads each one. | G3 | none | ~150 lines |
| 3 | **Seed-liquidity step for non-anvil chains.** Write a script entry that mints `FaucetToken` legs and USDG, mints basket shares, and adds a range around NAV through the PositionManager from task 2. Use the same range as `Demo` (`C/script/Demo.s.sol:355`). | G6 | 2 | ~250 lines |
| 4 | **Wire `Smoke.s.sol` for 46630.** Take the periphery from task 2 instead of mainnet constants (`C/script/Smoke.s.sol:92-95`). Fund through `FaucetToken.mint` instead of `anvil_setStorageAt`, and skip the time-moving steps. | G8 | 2, 3 | ~250 lines |
| 5 | **ops: broadcast testnet.** Run phase A, then `keeper mirror`, then phase B ([testnet.md:14-34](testnet.md)), then task 3's seed and task 4's smoke. Commit `contracts/deployments/46630.json` and `infra/keeper/deployments/46630.json`. Set the `KEEPER_*` secrets and `KEEPER_ENABLED=true`. | G5 | 1, 2, 3, 4 | ~50 lines |
| 6 | **ops: first keeper ticks.** Run `tick --dry-run`, then `tick` until every ready day of the 150-day window is sampled. Confirm `riskOf` returns `frozen == false`. | G5 | 5 | docs only |
| 7 | **Testnet gateway.** Add a small server, or a profile of `ops/fork/serve.mjs`. It serves `/rpc` for 46630 with the same allowlist plus `eth_getLogs` capped to a block range, and a static `/config.json` built from the task 5 files and task 2's periphery. | G2, part of G19 | 2, 5 | ~250 lines |
| 8 | **Testnet faucet.** Send USDG and legs through `FaucetToken.mint`, either as a server-side relayer with rate limits that survive a restart, or as a web adapter that calls `mint` from the user's wallet. Link the Robinhood testnet ETH faucet for gas. | G1, G26 | 7 | ~200 lines |
| 9 | **Host the app and the gateway.** Deploy the web build with `STARR_FORK_ORIGIN` pointing at the gateway, deploy the gateway on a small VM, and publish one public URL. | G4 | 7, 8 | ~100 lines |
| 10 | **Keeper alerting.** Make a failed `keeper.yml` run notify someone, and add a scheduled check that fails when `riskOf` is frozen or a grade is older than 20h. | G11 | 6 | ~150 lines |
| 11 | **Create-basket use case.** Add a factory port and fork adapter: a salt search for an address below USDG (`C/src/contracts/StarrBasketFactory.sol:55`), then `createBasket`, `PoolManager.initialize` at NAV, and `poke`. | G17 | 7 | ~350 lines |
| 12 | **Create-basket UI.** Add a form on Curate for legs and units, with an NAV preview and a step list. | G17 | 11 | ~350 lines |
| 13 | **Testnet E2E.** Add a Playwright run against the public URL that connects a test wallet, uses the faucet, swaps, mints and redeems, adds and removes liquidity, and bids. | G23 | 9 | ~300 lines |
| 14 | **Docs refresh.** Fix the stale lines in [stale docs](#stale-docs), settle the Curator naming, and add an operator runbook covering keeper health, a frozen grade, a dead feed and redeploying. | G27, G28 | 9 | ~250 lines |

Tasks 11 to 14 can run in parallel once task 9 lands. After task 9, a user can do everything except create a basket. After task 12, every capability works.

## 5. Path to mainnet

| # | Task | Closes | Depends on |
| --- | --- | --- | --- |
| 1 | Settle the immutable choices: the fee ladder, whether 4 of the 12 notches stay unreachable (G13), and whether the DD notch (#19) ships first. There is no setter after `lock()`. | G13, G14 | none |
| 2 | Get a professional audit of the hook, seat, vault, oracle and factory, fix its findings, and set up a disclosure channel ([SECURITY.md:5](../SECURITY.md)). | G25 | 1 |
| 3 | Provision an archive RPC and confirm that the Blockscout verifier API answers JSON ([live.md:46-49](live.md)). | G9 | none |
| 4 | Mainnet keeper: either extend `infra/keeper` to 4663 without the mirror step (today the schema has `chainId: z.literal(46630)` at `K/src/infrastructure/config.ts:33`), or host `Keeper.s.sol`'s crontab on a server with alerting. Fund the keeper account. | G10, G11 | 3 |
| 5 | Make `Smoke.s.sol` run against a live deployment without anvil RPCs, and add tests for `Live.s.sol`, `Keeper.s.sol` and `Smoke.s.sol`. Run the fork integration tests in CI or on a schedule. | G8, G24 | testnet 4 |
| 6 | **ops:** broadcast `deploy:live`, then about 21 catch-up runs until the grade unfreezes ([live.md:19-32](live.md)). | G9 | 2, 3, 4, 5 |
| 7 | **ops:** seed mainnet liquidity with real USDG and stock tokens around NAV (testnet task 3 against 4663 addresses). | G6 | 6 |
| 8 | Add a mainnet web profile: a gateway for 4663, no faucet, explorer links (G21), and a public URL with risk disclaimers. | G2, G4, G21 | 6, testnet 9 |
| 9 | Write an incident runbook. With no pause or admin, recovery means a new deployment and migrating users ([SECURITY.md:42](../SECURITY.md)). | G15, G28 | 6 |

## 6. Open questions for the maintainer

1. Should the testnet registry be the TECH legs only, or all 19 demo legs? It locks at deploy, and more legs mean a larger keeper catalog and a longer mirror backfill.
2. Is it intended that notches 0, 3, 6 and 9 (A+, B+, C+, D+) can never be reached until #19 lands? If so, the A+ fee of 100 pips is reached only as notch 1.
3. Which testnet faucet design: a server-signed relayer, or the user's wallet calling `FaucetToken.mint` directly? Where do users get testnet ETH?
4. Who seeds the initial liquidity, with how much and over what range, on testnet and on mainnet?
5. Where should the app, the gateway and the keeper run, and which archive RPC provider is in budget?
6. Can the testnet gateway allow a range-capped `eth_getLogs`, or should STARR build the indexer from [ADR 0009:59](adr/0009-web-frontend.md)?
7. "Curator" means the basket creator in [architecture.md:5](architecture.md) but the seat bidder in the app (`W/app/app/curate/page.tsx:7`, `W/interface/ui/organisms/landing/actionItems.ts:41`) and in [pitch.md:37](pitch.md). [flows.md:36](product/flows.md) admits the split. Which name wins: "Creator" for the factory caller, or "Seat holder" in the app?
8. Should #390 (DEFN and HBETA on the fork) be closed? PR #382 already deploys five fork baskets (TECH, MEGA, CHIPS, BALLAST, MOONSHOT), and the web no longer lists DEFN or HBETA.
9. Should the mainnet keeper reuse `infra/keeper` or keep the forge crontab?
10. Are Short (#111) and the Token Jar fee ETF (#100) out of scope for "functional"? This report assumes yes.

---

## Gap register

Evidence prefixes: `C/` is `contracts/`, `K/` is `infra/keeper/`, `F/` is `ops/fork/`, and `W/` is `web/src/`.

| ID | Layer | Gap | Evidence | Severity |
| --- | --- | --- | --- | --- |
| G1 | Keeper/ops, Web | The faucet works on the fork only. The web posts to `/faucet`; the server signs with an unlocked anvil account. On 46630, `FaucetToken.mint` is public but unused by the app, and nothing dispenses testnet ETH. | `W/infrastructure/fork/wallet.ts:100-110`, `F/README.md:93`, `F/serve.mjs:101-134`, `C/src/contracts/testnet/FaucetToken.sol:34` | blocker |
| G2 | Web, Hosting | The config comes only from the fork server through Next rewrites. The RPC must be same-origin, and any failure falls back to demo mode. The app hard-codes no chain, so 46630 works once a gateway serves its config. | `web/next.config.ts:3-4,23`, `W/infrastructure/config.ts:7-26,50-58`, `W/interface/composition.ts:66-77` | blocker |
| G3 | Script, Web | No PositionManager, UniversalRouter, V4Quoter or StateView address for 46630 exists in the repo. `Smoke` hard-codes the mainnet ones. | `C/script/Smoke.s.sol:92-95,179`, [testnet.md:45](testnet.md) | blocker |
| G4 | Hosting | There is no public URL, deploy config or Dockerfile. The fork goes public through a manual `cloudflared` tunnel. | `F/README.md:9`; `fd` finds no `vercel.json`, `Dockerfile` or `fly.toml` | blocker |
| G5 | Script, Keeper/ops | Testnet has never been broadcast. Only the example deployment exists, and the ADR action item is still open. | `K/deployments/46630.example.json`, [ADR 0012:48](adr/0012-keeper-infrastructure.md), `.github/workflows/keeper.yml:19` | blocker |
| G6 | Script | The deploy initializes the pool at NAV but adds no liquidity. Only `Demo` adds liquidity. An empty pool's price is unanchored. | `C/script/Deploy.sol:205-206`, `C/script/Demo.s.sol:355`, [SECURITY.md:40](../SECURITY.md) | blocker |
| G7 | Script, Keeper | Testnet stand-ins drop every listed leg, so only QQQ, NVDA, TSLA and SPY are mirrored. The keeper schema rejects sources outside its 13-feed catalog. New testnet baskets are limited to TECH's legs. | `C/script/Testnet.s.sol:121-123`, `K/src/infrastructure/feeds.ts:18-32`, `K/src/infrastructure/config.ts:35` | major (decide before deploy) |
| G8 | Script, Tests | `Smoke` is not wired for 46630: `pm` is set only for 4663 and 466399, and it relies on anvil cheat RPCs. | `C/script/Smoke.s.sol:179`, `C/script/Demo.s.sol:450-457`, [testnet.md:45](testnet.md) | major |
| G9 | Script | Mainnet has had dry runs only. The verifier URL is unconfirmed, and the seed window needs about 21 runs of 10 to 12 minutes each. | [live.md:5,26,49](live.md) | blocker (mainnet) |
| G10 | Keeper/ops | The keeper service supports 46630 only. The mainnet keeper is an unhosted forge crontab. | `K/src/infrastructure/config.ts:33`, `C/script/Keeper.s.sol:17-22`, [live.md:32](live.md) | blocker (mainnet) |
| G11 | Keeper/ops | There are no retries, alerts, metrics or health endpoint: only JSON logs to stdout, run by GitHub Actions cron (best effort, 14-minute timeout). | `K/src/infrastructure/adapters/runtime.ts:11-17`, `.github/workflows/keeper.yml:4-5,21`; `rg 'retry\|alert\|metric\|health'` finds no match | major |
| G12 | Keeper/ops | One immutable key writes every testnet price, so rotating it means redeploying the mirrors. | `C/src/contracts/testnet/MirrorAggregator.sol:21,40`, [testnet.md:44](testnet.md) | minor |
| G13 | Contract | Only 8 of the 12 notches are reachable. The base is 1, 4, 7 or 10, and the adjustment is 0 or +1. | `C/src/contracts/StarrRiskOracle.sol:482-486,520` | decide |
| G14 | Contract | The fundamentals reporter and the DD notch are declared but not implemented. | `C/src/interfaces/IStarrRiskOracle.sol:11`, `C/src/contracts/StarrRiskOracle.sol:18`, #19 | minor |
| G15 | Contract | By design there is no pause, admin or upgrade. A broken feed stops sampling, and the only fix is a redeploy. | [SECURITY.md:9,42](../SECURITY.md), `C/test/unit/Deploy.t.sol:123` | decide |
| G16 | Contract | Legs are assumed to have 18 decimals, and a feed above 18 decimals panics. Testnet stand-ins copy the mainnet decimals. | `C/src/libraries/NavLib.sol:20`, `C/src/contracts/StarrRiskOracle.sol:135`, `C/script/Testnet.s.sol:130` | minor |
| G17 | Web | There is no create-basket flow. The factory needs a mined salt; then the pool needs initializing, a poke and liquidity. | `W/interface/ui/organisms/landing/actionItems.ts:43`, `C/src/contracts/StarrBasketFactory.sol:55` | major |
| G18 | Web | Approvals and the swap run behind one button, with no step list. A mid-plan revert shows only "reverted". | `W/interface/containers/basket/TradeTicketContainer.tsx:59`, `W/infrastructure/fork/sendPlan.ts:14-22` | minor |
| G19 | Web, ops | There is no history: `eth_getLogs` is blocked and there is no indexer. LP token ids live in `localStorage`, and the grade history is empty. | `F/policy.mjs:7-12`, `F/README.md:91`, `W/infrastructure/browser/positionStore.ts:4`, `W/infrastructure/fork/risk.ts:41` | major |
| G20 | Web | The "ago" label shows the oldest feed's age, not the last poke. Staleness is a yes/no flag. | `W/application/use-cases/watchBasketNav.ts:17`, `W/application/use-cases/riskView.ts:19` | minor |
| G21 | Web | There are no block explorer links, and `wallet_addEthereumChain` sends none. | `W/interface/containers/shared/txView.ts:4-16`, `W/infrastructure/fork/wallet.ts:61` | minor |
| G22 | Web | Display shortcuts: the market-hours badge ignores DST, so it is wrong in winter, and Earn TVL assumes full range. | `W/domain/time.ts:25`, `W/domain/earn.ts:20` | minor |
| G23 | Tests | There are no E2E tests: 148 vitest files and no Playwright or Cypress. | `web/vitest.config.ts`; `fd playwright` finds no match | major |
| G24 | Tests | `Live.s.sol`, `Keeper.s.sol` and `Smoke.s.sol` have no tests, and CI runs only `--match-contract Unit`. | `.github/workflows/ci.yml:60` | major |
| G25 | Security | Unaudited. | [SECURITY.md:5,46-52](../SECURITY.md) | blocker (mainnet) |
| G26 | ops | The faucet rate limit is in memory and resets on restart. | `F/policy.mjs:37` | minor |
| G27 | Docs | Docs are stale, and "Curator" has two meanings (see below). | [Stale docs](#stale-docs) | minor |
| G28 | Docs | There is no operator runbook for monitoring, incidents or recovery, only deploy runbooks. | `rg 'runbook\|incident\|rotate' docs` finds only [testnet.md](testnet.md) and [live.md](live.md) | major |

## Known gaps checked

| Claim | Verdict | Evidence |
| --- | --- | --- |
| The fork RPC blocks `eth_getLogs`, so there is no history or indexer | Confirmed. The web reads receipts only, for LP token ids. | `F/policy.mjs:7-12`, `W/infrastructure/fork/pool.ts:66` |
| Seeding the market feeds needs an archive RPC | Confirmed for forge seeding (`Live`, `Keeper.s.sol`) and for the anvil fork. For the testnet keeper's mirror, **To verify**: it reads `getRoundData` at `latest`, so a full node may be enough. | `C/script/Keeper.s.sol:20`, [live.md:44,48](live.md), `F/README.md:12`, `K/src/application/use-cases/mirror-feeds.ts:30-37` |
| `Smoke.s.sol` is not wired for 46630 | Confirmed (G3, G8). | `C/script/Smoke.s.sol:92-95,179` |
| Does the web support chain 46630? | Partly. Nothing is hard-coded, but it needs a same-origin gateway, a config with 46630 periphery addresses, and a faucet (G1 to G3). Only the separate grade card hard-codes 4663. | `W/infrastructure/config.ts:7-26`, `web/grade-card/model.mjs:110` |

## Shortcuts in code

`rg -n 'shortcut:|TODO|FIXME' contracts infra ops web/src` finds no TODO or FIXME. It finds these shortcuts:

| Where | Limit | Gap |
| --- | --- | --- |
| `C/src/contracts/StarrRiskOracle.sol:135` | A feed above 18 decimals panics. | G16 |
| `C/src/libraries/NavLib.sol:20` | Legs are assumed to have 18 decimals. | G16 |
| `C/test/utils/mocks/MockStockToken.sol:47` | An infinite loop stands in for a gas burner (test only). | none |
| `F/policy.mjs:37` | The faucet limiter is in memory. | G26 |
| `W/domain/time.ts:25` | No DST and no holidays. | G22 |
| `W/domain/earn.ts:20` | Full-range virtual reserves. | G22 |
| `W/infrastructure/demo/market.ts:44` | Fixed idiosyncratic volatility (demo only). | none |
| `W/infrastructure/demo/pool.ts:9` | Float price math (demo only). | none |
| `W/interface/containers/basket/TradeTicketContainer.tsx:59` | One CTA for the whole plan. | G18 |
| `W/interface/containers/basket/BasketChartContainer.tsx:32` | Only the first three legs are charted. | minor |

There is also a stale test comment at `C/test/unit/oracle/Registry.t.sol:145` ("sampling itself is not implemented yet").

## Stale docs

| Doc | Says | Code |
| --- | --- | --- |
| [architecture.md:17](architecture.md) | The hook and seat are built for one pool until #106, and the deploy trades a SPY/USDG stand-in until #85. | Both are singletons keyed by basket, and the deploy creates a vault basket: `C/script/Deploy.sol:202-206`. |
| [architecture.md:24](architecture.md) | "Keeper (planned)" | `C/script/Keeper.s.sol` and `infra/keeper` exist. |
| [architecture.md:85](architecture.md) | Notch 0..11 | Only 8 notches are reachable (G13). |
| [architecture.md:91-93](architecture.md) | "No `web/` API exists yet"; a planned API | The app reads the chain directly. `W/app/api` does not exist, and ADR 0005:7,40 still describes the route. |
| [product/flows.md:17](product/flows.md) | Claiming owed legs is "Adapter only, no screen". | Portfolio claims them: `W/interface/containers/portfolio/PortfolioContainer.tsx:50`. |
| [product/flows.md:240-242](product/flows.md) | The Trade card, `?side=sell` and Portfolio are "Planned". | `W/app/app/portfolio/page.tsx`, `W/interface/containers/basket/TradePanelContainer.tsx` |
| [product/flows.md:223](product/flows.md) | Settle is in the keeper panel. | Settle is on the seat card only: `W/interface/containers/curate/CurateContainer.tsx:29`. |
| [frontend.md:197](frontend.md), [product/flows.md:144](product/flows.md) | The fork's vault lacked `claim` on 2026-12-02, so the app reports claim as unavailable. | The app now hard-codes `claimDeployed: true` (`W/infrastructure/fork/index.ts:62`) and the vault has `claim` (`C/src/contracts/StarrBasketVault.sol:79`). Whether the running fork has it is **To verify**. |
| [live.md:44](live.md) | 36 feeds, from 35 assets | `Deploy.sol` registers 34 assets, so there are 35 feeds. |
| Curator | Basket creator in [architecture.md:5](architecture.md) | The seat bidder in the app and in [frontend.md:18](frontend.md) and [pitch.md:37](pitch.md) (open question 7). |

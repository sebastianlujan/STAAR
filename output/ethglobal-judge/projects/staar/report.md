# STARR — 7/10 provisional

**Favorite: no · Flag: no.** A single onchain risk grade changes both what traders pay and what a manager must bid for tomorrow’s fee income. That mechanism fits the Active Management and Curation track. The strongest evidence is in its settlement code. Public adoption and LP returns are unproven.

## Built at the event

**Rule check: OK on available evidence.** The first reachable commit, `e4e4731`, initialized an empty tree on November 30. Scaffolding, interfaces and implementation followed across 190 commits through December 2. This fits the November 16–December 3 hookathon window. OpenZeppelin provides BaseHook, Uniswap provides PoolManager and Solady supplies math and token utilities. The grade calculation, seat auction and conditional fee routing are project code. Formal sponsor entries and independent cross-repository provenance were unavailable. [Event schedule](https://atrium.academy/sponsors) · [Dependency credits](../../../../README.md#L175)

## Onchain reality — partial

Independent read-only calls reached local fork chain **466399**. Its config listed one Tech basket. Hook `0x269E0b4D3F70301b7fB22f0441Ff104B67e8aac4` had 9,541 bytes of deployed code. The oracle returned notch **10**, frozen **false**, for vault `0x2954588503F52c09533D2516795610b111e890db`. The ABI returns a uint8 and bool in that order. The local UI returned HTTP 200 from a separate serving worktree. A public network deployment, rendered screens and wallet settlement were unverified. [Oracle signature](../../../../contracts/src/contracts/StarrRiskOracle.sol#L178) · [Documented demo tunnel](../../../../docs/pitch.md#L55)

| Component | Evidence |
|---|---|
| Risk oracle | Solidity checks feed rounds, updates moments and exposes grade freshness. A keeper can supply hints, but the contract reads the aggregator itself. On testnet a single keeper writes the mirrored prices, and the stock and quote tokens are faucet assets. [Round checks](../../../../contracts/src/contracts/StarrRiskOracle.sol#L349) · [Testnet trust model](../../../../docs/testnet.md#L44) |
| Swap and seat | Real v4 callbacks select the LP fee or mint ERC-6909 fee claims to the seated manager. The auction accepts bids, settles a one-day term and donates vested rent to in-range LPs. This needs blockchain settlement because traders, bidders and LPs share enforceable rights over the same pool income. [Fee routing](../../../../contracts/src/contracts/StarrHook.sol#L215) · [Claim minting](../../../../contracts/src/contracts/StarrHook.sol#L152) · [Seat settlement](../../../../contracts/src/contracts/StarrSeatAuction.sol#L164) |
| User interface | The configured fork wallet sends transactions. Missing settings or an unreachable RPC select a seeded demo. Even with a fork connection, short-market open and close are explicitly unavailable. [Source detection](../../../../web/src/interface/composition.ts#L66) · [Wallet submission](../../../../web/src/infrastructure/fork/wallet.ts#L92) · [Short preview](../../../../web/src/infrastructure/preview/shortMarket.ts#L35) |

**Sponsor depth.** Uniswap v4 is deep: removing its PoolManager callbacks, claims and donations removes the product. Chainlink is substantive through historical round validation and freshness checks. Robinhood supplies the target stock-token market and fork state. Ondo is shallow: the keeper catalogs its feeds, while no Ondo token is a basket constituent. [Chain configuration](../../../../contracts/script/Deploy.sol#L91) · [Partner disclosures](../../../../README.md#L159)

## What changes the verdict

The hook calls the seat auction before a liquidity change, so a successful accrual pays existing LPs before a new position joins. The hook catches accrual failures to keep the pool action available. The repository includes PoolManager tests for frozen swaps, LP exits and seated versus unseated fees. These are stronger evidence of a working mechanism than dashboard numbers alone. [Liquidity callback](../../../../contracts/src/contracts/StarrHook.sol#L188) · [PoolManager scenarios](../../../../contracts/test/unit/hook/StarrHookPoolManager.t.sol#L102)

The 106-day replay exercises the grader. The rent model assumes $100,000 in reference daily volume. [Calibration inputs](../../../../sim/README.md#L42) It gives no direct evidence that competitive bidders will appear or that rent covers LP losses. The documented public demo URL failed DNS resolution during this review. Revalidate the link from outside the host network before submission and replace it if it still fails. Stale inputs halt trading until a keeper catches up. The documented mainnet broadcast is pending. [Replay](../../../../contracts/test/integration/Replay.t.sol#L19) · [Deployment status](../../../../README.md#L36) · [Keeper dependency](../../../../README.md#L141)

## Ask the team

- Show one seated swap. Which currency does the manager receive on exact-output trades, and how would an LP independently reconcile the fee? [Hook accounting](../../../../contracts/src/contracts/StarrHook.sol#L139)
- If no one bids during a volatility spike, who bears the loss? What realized LP outcome would justify your rent floor? [Rent calculation](../../../../contracts/src/contracts/StarrSeatAuction.sol#L322)
- Which displayed actions can a judge reproduce against the fork after disabling demo fallback? [Source detection](../../../../web/src/interface/composition.ts#L66)

## Scores reconciled against December 1

| Criterion | Dec 1 | Dec 2 corrected | Evidence for the change |
|---|---:|---:|---|
| Technicality | 5 | 8 | The earlier review already credited the oracle, hook, seat and vault. The new singleton hook, continuous rent accrual and loss-based floor add engineering depth. A fork read now confirms deployed bytecode and grade. |
| Originality | 7 | 7 | The dual use of the grade and the am-AMM prior art were already known. The new rent calibration refines the original idea. |
| Practicality | 5 | 6 | The deployment now launches the tradable basket through the factory at NAV. The smoke script targets that basket. An independently completed user journey remains unverified. |
| UI/UX/DX | 4 | 6 | The grade card now gets its chain ID from config. Fork adapters and wallet submission address concrete integration gaps. Visual and interaction quality remain unobserved. |
| WOW | 5 | 7 | A judge can inspect the mechanism on a running fork. The fee-and-rent idea was present on December 1, and no full settlement was witnessed. |
| Demo | 4 | 6 | The earlier fork verification was blocked. This time the judge read a real grade on the local fork. No swap, bid or claim was observed, and the public demo URL failed DNS resolution. |
| Presentation | judge to score | judge to score | No pitch transcript or judge notes. Excluded both times. |
| **Rounded overall** | **5** | **7** | **30/6 = 5.00** for December 1; **40/6 = 6.67** for December 2. |

**Score correction.** The first pass on December 2 gave 8/10 (47/6). It double-counted the original mechanism as new novelty and credited the interface and demo beyond what the judge observed. The corrected evaluation compares `8489720` with `e7f77fc`. The basket deployment landed in `5145747`, router smoke script in `555742a`, chain-ID fix in `9fa9eb0`, continuous rent in `e3e3e39` and the loss-based floor in `18623b7`. [Basket smoke flow](../../../../contracts/script/Smoke.s.sol#L107)

**Case for winning.** A market maker can bid against an explicit measure of basket risk, and the hook enforces who gets paid on every swap. **Case against.** A competitor showing sustained real bids, rent and LP outcomes would have stronger evidence that its mechanism improves a market.

**Review scope.** Local checkout at `e7f77fc27ae2e2b0848fe890298304e867e2f5b2`, branch `feature/web-component-folders`, with 240 initial status entries during UI reorganization. The final check returned the same HEAD and status count. Other worktrees were excluded. This was a read-only inspection of project code. Tests were not run.

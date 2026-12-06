# Product flows

One map of STARR's users, flows and screens, shared by designers and reviewers. Contract calls and errors are specified in [frontend.md](../frontend.md); this page says when each one happens.

## What STARR is

STARR is a basket DEX. A basket is an ERC-20 backed in kind by fixed units of Robinhood stock tokens. Each basket trades against USDG on a Uniswap v4 pool. One on-chain risk grade, A+ to D-, sets two prices: the pool's swap fee ([ADR 0007](../adr/0007-hook-fee-policy.md)) and the rent floor for the pool's fee-rights seat ([ADR 0008](../adr/0008-seat-auction-rent.md), [ADR 0014](../adr/0014-lvr-priced-seat-floor.md)). When the grade is stale or a leg is paused, the basket freezes: swaps and bids halt, exits keep working.

## Features

Truth is the contracts and `web/` on `develop`.

| Feature | On-chain | In the app today | Planned |
| --- | --- | --- | --- |
| Buy/Sell BASKET for USDG (UniversalRouter + Permit2, USDG only) | Built | Live on the fork, in a collapsible ticket on the basket page | Primary Trade card |
| Mint/Redeem in kind (needs every leg; no zap) | Built | Live on the fork | "In kind" mode of the Trade card |
| Claim owed legs after a redeem (`vault.claim`) | Built | Adapter only, no screen | Portfolio |
| LP add/remove, positions list | Built | Live on the fork (Earn) | Restyle |
| Seat bid, settle, refund, claim fees | Built | Live on the fork (Curate) | Restyle |
| Refresh grade (`poke`), pay out rent (`drip`), anyone | Built | Live on the fork (Protocol) | Also offered on the frozen state |
| Create a basket (factory, permissionless) | Built | None | Out of scope: "not in the app yet" |
| Short | Not built | Preview labelled Illustrative | Keep Illustrative, below the fold |
| Several baskets | Factory built | Real baskets plus two illustrative fakes (DEFN, HBETA) in the list | Real baskets only in the app; fakes only on the landing, labelled Illustrative |

## Users

| User | Goal | Entry point | Key screen |
| --- | --- | --- | --- |
| **Investor** (primary) | Buy and sell a basket with USDG, see its risk first, track holdings | Landing "Trade baskets" | Basket page, Trade card |
| **LP** | Earn the grade fee (unseated) or the rent (during a term); exit at any time | Earn | Pool card |
| **Curator** (seat holder, `manager` in code) | Win the fee-rights seat, collect the grade fee | Curate | Seat card |
| **Arbitrageur** | Mint or redeem at fixed units when the pool price drifts from NAV | Basket page, "In kind" | Trade card, In kind mode |
| **Keeper** (anyone) | Keep grades fresh, pay out rent, settle ended auctions | Protocol | Keeper panel |
| **Integrator** | Read `riskOf(basket)` from another contract or app | Protocol | Integrator snippet |

Naming: [architecture.md](../architecture.md) uses "curator" for the basket creator and "seat holder" for the bidder. This page and the app follow [frontend.md](../frontend.md): Curator is the seat holder. The creator has no screen.

## Shared states

Every flow below can hit these. Each screen shows the state in words, never only in color.

| State | Trigger | What the screen does |
| --- | --- | --- |
| Not connected | No wallet | Primary button reads "Connect wallet" |
| Wrong network | `eth_chainId` is not `0x71ddf` (466399, the fork) | "Switch network" (`wallet_addEthereumChain`) |
| Demo data | No fork config, or read-only | Numbers labelled Demo; writes say "Demo data · connect to the fork to do this for real" |
| No funds | USDG or leg balance is 0 | Inline "Get test funds": `POST /faucet`, 2,500 USDG, 0.05 ETH, 2 of each leg; 429 means once per 24h |
| Approval needed | ERC-20 or Permit2 allowance short or expired | Approval shown as a numbered step before the action |
| Insufficient balance | Amount above wallet balance | Button disabled, "Not enough USDG/BASKET" |
| Frozen | `riskOf` returns `frozen = true` | Swaps and bids disabled with the reason; exits stay enabled (F3) |
| Tx failed | Revert | Decoded message from the error table in [frontend.md §5](../frontend.md#decoding-errors) |

## Flows

### F1 Buy (investor, first time)

- **Preconditions:** basket pool initialized; grade not frozen.
- **Result:** "You hold N BASKET · View in Portfolio".

```mermaid
flowchart TD
  L["Landing: Trade baskets"] --> B["Baskets list"] --> P["Basket page: grade, allocation, Trade card [Buy]"]
  P --> C{Wallet connected?}
  C -- no --> CW["Connect wallet"] --> N
  C -- yes --> N{"Chain 466399?"}
  N -- no --> SW["Switch network: wallet_addEthereumChain"] --> F
  N -- yes --> F{"USDG > 0?"}
  F -- no --> FA["Get test funds: POST /faucet"] --> A
  F -- yes --> A["Amount, Half / Max"]
  A --> Q["Quote: V4Quoter.quoteExactInputSingle via eth_call. Shows You receive, fee at grade, price impact, min received"]
  Q --> FZ{"riskOf frozen?"}
  FZ -- yes --> F3["F3 Frozen"]
  FZ -- no --> S1["Step 1, once: USDG.approve(permit2, max)"]
  S1 --> S2["Step 2, if short or expired: Permit2.approve(USDG, universalRouter, amount, expiration)"]
  S2 --> S3["Step 3: UniversalRouter.execute V4_SWAP, zeroForOne = false, amountOutMinimum = minOut"]
  S3 --> OK["Success: You hold N BASKET · View in Portfolio"]
  S3 -. revert .-> E["V4TooLittleReceived: price moved; StarrHook_Frozen: paused"]
```

| Edge | Behavior |
| --- | --- |
| Thin liquidity | The quoter returns a partial fill instead of reverting; warn when price impact exceeds slippage |
| Seated pool | Fee row reads the same grade fee; it goes to the curator, not LPs |
| Demo data | Buy simulates; nothing is sent |

### F2 Sell

- **Preconditions:** BASKET balance > 0; grade not frozen.
- **Entry:** basket page [Sell], or Portfolio row "Sell" (deep link `?side=sell`, planned).

```mermaid
flowchart TD
  E1["Basket page: Sell"] --> A
  E2["Portfolio row: Sell"] --> A
  A["Amount, Max"] --> Q["Quote: quoteExactInputSingle, zeroForOne = true"]
  Q --> P2["If short or expired: Permit2.approve(BASKET, universalRouter, amount, expiration)"]
  P2 --> X["UniversalRouter.execute V4_SWAP"]
  X --> OK["Success: received N USDG"]
```

| Edge | Behavior |
| --- | --- |
| ERC-20 approve | Never for BASKET: the vault reports an infinite Permit2 allowance; `approve(permit2, x < max)` reverts `Permit2AllowanceIsFixedAtInfinity` |
| Frozen | Sell disabled; Redeem in kind (F5) still works |

### F3 Frozen basket

- **Trigger:** never poked, a grade not poked for 25h (73h Saturday to Monday), or a paused leg or feed.
- **Rule:** fail closed for swaps and bids; every exit stays open ([frontend.md §5](../frontend.md#5-rules-the-ui-must-respect)).

```mermaid
flowchart TD
  R["riskOf(basket) returns frozen = true"] --> W["Card: Paused for safety · LP exits open, with the reason"]
  W --> Y{Reason}
  Y -- "stale grade" --> PK["Refresh grade: oracle.poke(basket), anyone"]
  PK --> RR["Read riskOf again"] --> OK{"Still frozen?"}
  OK -- no --> T["Buy and Sell re-enabled"]
  OK -- yes --> W
  Y -- "paused leg or feed" --> WAIT["No action; wait for the token or feed"]
  W --> X["Still open: redeem, mint, LP add/remove, claim owed, withdrawRefund, claimFees, settle, drip"]
```

| Disabled while frozen | Why |
| --- | --- |
| Buy, Sell | Hook `beforeSwap` reverts `StarrHook_Frozen` |
| Seat bid | Seat reverts `StarrSeatAuction_Frozen` |

### F4 Portfolio (planned route `/app/portfolio`)

- **Preconditions:** wallet connected on the fork. The RPC has no `eth_getLogs`, so LP token ids come from local storage of mint receipts.

```mermaid
flowchart TD
  P["Portfolio"] --> H["Basket holdings: balanceOf, value at pool price (StateView.getSlot0)"] --> HS["Sell (F2)"]
  P --> LP["LP positions: stored token ids, getPositionLiquidity"] --> LR["Remove (F6)"]
  P --> OW["Owed legs: vault.owed(token, account) per leg"] --> OC["Claim: vault.claim(token, to)"]
  P --> RF["Seat refunds: seat.refunds(bidder)"] --> RW["Withdraw: seat.withdrawRefund()"]
  P --> FC["Curator fees: PoolManager.balanceOf(owner, currency id)"] --> FO["Once: setOperator(seat, true)"] --> FL["seat.claimFees(currency, amount)"]
```

| Edge | Behavior |
| --- | --- |
| Empty | One line per section: "Nothing here yet" with the action that fills it |
| Claim not deployed | The live fork's vault lacks `claim` (frontend.md, checked 2026-12-02): show "unavailable until the fork is redeployed" |
| Fees in two currencies | Seated claims accrue in each swap's output currency; show USDG and BASKET rows |

### F5 In kind (arbitrageur)

- **Preconditions:** for Mint, every leg at `ceil(shares × units / 1e18)`; for Redeem, BASKET balance. Works while frozen.

```mermaid
flowchart TD
  M["Trade card: In kind"] --> K{Mode}
  K -- Mint --> CL["Per-leg checklist: have / need, vault.legs()"]
  CL --> AP["Per short leg: leg.approve(vault, need)"] --> MI["vault.mint(shares, receiver)"] --> MO["Success: Minted"]
  K -- Redeem --> RD["vault.redeem(shares, receiver), no approval"] --> OW{"Any LegOwed in the receipt?"}
  OW -- no --> RO["Success: legs received"]
  OW -- yes --> PC["Portfolio: Claim owed (F4)"]
```

| Edge | Behavior |
| --- | --- |
| Missing a leg | Mint disabled; the checklist names the leg; no zap exists |
| Paused or blocklisted leg | Redeem still succeeds; that leg becomes owed |
| Rounding | Mint pulls `ceil`, redeem pays `floor`; previews use the same math |

### F6 LP

- **Preconditions:** both BASKET and USDG; pool initialized.

```mermaid
flowchart TD
  E["Earn"] --> PC["Pool card: fee now (feeByNotch), grade, pool price vs NAV warning, seated or not"]
  PC --> AD{Action}
  AD -- Add --> A1["Once: USDG.approve(permit2, max)"] --> A2["Permit2.approve(token, positionManager) for both"] --> A3["PositionManager.modifyLiquidities MINT_POSITION, SETTLE_PAIR"] --> A4["Store tokenId from the Transfer log"]
  AD -- Remove --> R1["modifyLiquidities DECREASE or BURN, TAKE_PAIR; no approvals"]
  AD -- Collect --> R2["modifyLiquidities DECREASE with liquidity 0"]
```

| Edge | Behavior |
| --- | --- |
| Seated pool | "LP fee 0 this term; you earn the rent" |
| Price far from NAV | Warning before Add |
| Frozen | Add and Remove both work; the hook's liquidity callbacks read no grade |
| Gas | The first swap or liquidity change in a block may pay out rent: add ≥120k gas margin |

### F7 Curator

- **Preconditions:** pool initialized; grade not frozen; no term running.

```mermaid
flowchart TD
  C["Curate: seat card"] --> S{"Seat state: seat.auction, seat.term"}
  S -- Idle --> B0["Floor = max(minRent(notch), lvrRent(basket))"]
  S -- "Auction open (countdown)" --> B1["Floor = max(floor, high bid + 5%)"]
  S -- "Auction ended" --> ST["Settle: seat.settle(basket), anyone"]
  S -- "Term running" --> TW["Bids closed until term.end"]
  B0 --> BD["USDG.approve(seat, amount), then seat.bid(basket, amount)"]
  B1 --> BD
  BD --> OB{Outbid?}
  OB -- yes --> RF["seat.withdrawRefund()"]
  OB -- no --> ST
  ST --> WON["Term starts: manager(basket) = you, 1 day"]
  WON --> OP["Once: PoolManager.setOperator(seat, true)"] --> CF["seat.claimFees(currency, amount)"]
```

| Edge | Behavior |
| --- | --- |
| Bid below floor | `StarrSeatAuction_BidTooLow`; show the floor and its source (grade or LVR) |
| Late bid | A bid in the last 5 minutes moves the end to 5 minutes after it |
| Frozen | Bids disabled; settle, refund and claim fees still work |
| Durations | Read `AUCTION_DURATION()` and `TERM_DURATION()` on-chain; the deploy uses 15 minutes and 1 day |

### F8 Keeper and Integrator

- **Preconditions:** none; every call is permissionless.

```mermaid
flowchart TD
  PR["Protocol page"] --> K["Keeper panel"]
  K --> PK["Refresh grade: oracle.poke(basket)"]
  K --> DR["Pay out rent: seat.drip(basket), tips the caller"]
  K --> SE["Settle ended auction: seat.settle(basket)"]
  PR --> I["Integrator snippet: oracle.riskOf(basket) returns (notch, frozen)"]
```

| Edge | Behavior |
| --- | --- |
| Nothing due | `drip` emits no `Dripped`; say "No rent due" |
| Daily sampling | The weekday grid sample with round hints runs off-app (`pnpm keeper`, `infra/keeper`) |

## IA

Top bar: **Starr** wordmark · Baskets · Portfolio · Earn · Curate · Protocol · network pill · wallet. Mobile bottom tabs mirror it (`web/src/interface/ui/organisms/shared/appRoutes.ts`). The theme is visual only and never names a route or product.

| Route | Screen | Status |
| --- | --- | --- |
| `/` | Landing, "Trade baskets" | Built |
| `/app` | Baskets list (shelf and table) | Built, labelled "Markets" today |
| `/app/b/[address]` | Basket page: grade, allocation, performance, Trade card | Built; Trade card planned |
| `/app/b/[address]?side=sell` | Basket page opened on Sell | Planned |
| `/app/portfolio` | Holdings, LP positions, owed legs, refunds, curator fees | Planned |
| `/app/earn` | Pools, add/remove liquidity, positions | Built |
| `/app/curate` | Seat state, bid, settle, refund, claim fees | Built |
| `/app/protocol` | Keeper panel, integrator snippet, contract map | Built |

The basket route takes the vault address; anything else is a 404.

## Honest limits

- **Fork only.** Everything runs on a Robinhood Chain fork (chain 466399). The mainnet deploy script exists; nothing is broadcast on 4663 yet. The fork URL is temporary.
- **Unaudited.** Reviews are AI-assisted; none is a professional audit.
- **Model-calibrated fees.** Fees (0.01% to 0.15%) and rent floors (10 to 150 USDG per term) come from an LVR model with a 100,000 USD/day reference pool. A real pool far from that misprices both.
- **Short is illustrative.** Not built.
- **No yield promises.** Fees and rent depend on volume and bidders; the app shows chain reads, not projections.
- **Every number is chain-read or labelled** Demo or Illustrative.
- **A keeper is needed.** Without one, grades go stale and the pool freezes; exits still work.
- **Not offered to US persons.**

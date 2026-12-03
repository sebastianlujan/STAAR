# UI audit: a compact app, grouped by stakeholder

Audit of `web/` on `develop` (after #395), in demo mode at 375×812 and 1440×900. Screenshots come from the Playwright suite (`pnpm --filter @starr/web test:e2e`, written to `web/e2e/screenshots/`, git-ignored); names below are those files. Users and flows are defined in [flows.md](flows.md). This page proposes; it implements nothing.

Severity: **High** blocks or misleads a user; **Med** costs real effort or space; **Low** is polish.

## 1. Current map

| Route | Section (top to bottom) | Stakeholder | Page height phone / desktop |
| --- | --- | --- | --- |
| `/app` Baskets | Search, grade filter, markets table | Investor | 838 / 900 |
| `/app/b/[address]` Basket | Header (grade, NAV, status strip) | Investor | 3030 / 2271 |
| | Chart: range, unit, overlays, expand | Investor | |
| | Where the money goes | Investor, LP | |
| | Inside the basket, Why this fee (with the full fee ladder) | Investor | |
| | Short (Illustrative, Coming soon) | none yet | |
| | Trade card: Buy / Sell, In kind (Mint / Redeem) | Investor, Arbitrageur | |
| | FAQ chips | Investor | |
| `/app/portfolio` | Baskets held (Sell, Buy more); owed legs, refunds, fees only when non-zero | Investor, Arbitrageur, Curator | 812 / 900 |
| `/app/earn` | FAQ chips; per basket ×5: pool card, money flow, Pool details, Add liquidity (with Remove inside) | LP | 6467 / 3858 |
| `/app/curate` | Basket select; seat card: stats, auction, bid, break-even | Curator | 1528 / 900 |
| `/app/protocol` | Per basket ×5: oracle health, fee ladder, keeper functions, integrator snippet; scenario simulator; contracts | Keeper, Integrator, demo visitor | 12337 / 7922 |
| Shell | Top bar (desktop) or bottom tabs (phone); Simulation / network pill; wallet; floating DEMO DATA badge | all | |

## 2. Problems

| # | Problem | Evidence | Severity |
| --- | --- | --- | --- |
| P1 | Protocol repeats four panels per basket: 20 panels, 12,337px on a phone. A keeper looks for one basket's state | `phone-protocol.png`; `ProtocolContainer.tsx` maps `OracleHealth`, `FeeLadder`, `KeeperPanelContainer`, `IntegratorSnippet` per row | High |
| P2 | The fee ladder appears 6 times: once in "Why this fee" on every basket page and once per basket on Protocol | `desktop-basket-tech.png` "Fee by grade"; `desktop-protocol.png` `region "TECH fee ladder"` | Med |
| P3 | Five "Keeper functions" regions share one unlabeled name; screen readers cannot tell them apart | `protocol.spec.ts` "keeper functions name their basket" (test.fail); `KeeperPanel.tsx` | Med |
| P4 | Earn shows five full pool cards, each with a money-flow figure, 3 copies of "Exits never freeze" and an "Expert" badge: 6,467px on a phone | `phone-earn.png`; `EarnPool.tsx` | High |
| P5 | Remove liquidity, the exit that never freezes, hides inside the collapsed "Add liquidity" disclosure | `earn.spec.ts` "Remove is reachable…" (test.fail); `EarnPool.tsx` `<details className={styles.add}>` | High |
| P6 | Demo is labeled three times: "Simulation" pill, floating DEMO DATA badge, and "Demo data" per card or form. The badge floats over content above the phone tabs | `phone-curate.png` badge over the High bid tile; `DataSourceBadgeContainer`, `NetworkPillContainer`, `ComingSoon` | Med |
| P7 | Two fixed bars on phone (Buy / Sell bar plus bottom tabs) take about 15% of an 812px screen on the basket page | `phone-basket-tech.png`; `TradeCard.module.css` `.bar`, `BottomTabs.module.css` | Med |
| P8 | `?side=sell` (Portfolio "Sell") preselects Sell but leaves the phone sheet closed; the user taps Sell again | `sell.spec.ts`, `portfolio.spec.ts` (test.fail, phone); `TradePanelContainer.tsx` `useState(false)` for `open` | High |
| P9 | The MOONSHOT page is 388px wide at 375px: the "Short MOONSHOT Illustrative" title overflows | `phone-basket-moonshot.png` (388px wide); `navigation.spec.ts` (test.fail, phone); `ShortPreview` title | High |
| P10 | Chart controls take three rows on phone (6 ranges, 2 units, 4 overlays, expand) before the chart; "Index" is both a unit and an overlay | `phone-basket-tech.png`; `RangeTabs`, `OverlayToggles` | Med |
| P11 | An illustrative, disabled Short form sits above the FAQ in the main column of every basket page | `desktop-basket-tech.png`, `phone-basket-tech.png`; `ShortPreviewContainer` | Med |
| P12 | Demo LP forms are inert (cannot type), while Buy simulates and Curate's bid field accepts input | `earn.spec.ts` "demo lets you try an LP amount" (test.fail); `CapabilityGate` | Med |
| P13 | Jargon on primary screens: "LVR", "Calibrated (LVR study)", "needs fundamentals (planned)" ×4, `poke` / `drip` / `sample`, "Band" | `desktop-basket-tech.png` "Why this fee"; `desktop-protocol.png` keeper list; `desktop-curate.png` floor note | Med |
| P14 | Buy success says only "Simulated, no funds moved"; flows.md F1 promises "You hold N · View in Portfolio" | `buy.spec.ts` (test.fail); `ticketView.ts` `swapStatusOf` | Med |
| P15 | Half / Max never appear in demo, so the demo never shows the amount shortcuts | `buy.spec.ts` (test.fail); `TradeTicketContainer.tsx` `fill` needs `holdings` | Low |
| P16 | Basket URLs only take the vault address; `/app/b/TECH` is a 404 | `navigation.spec.ts` (test.fail); `app/app/b/[id]/page.tsx` `isAddress` | Low |
| P17 | Portfolio hides owed legs, seat refunds and curator fees when they are zero, so their actions are undiscoverable | `portfolio.spec.ts` (test.fail); flows.md F4 "Empty" | Low |
| P18 | Curator and LP actions are three taps from the basket that motivates them; the basket page links to neither Earn nor Curate | `desktop-basket-tech.png`; `BasketContainer.tsx` | Med |
| P19 | On the fork, the top bar says "No wallet found" while Portfolio offers "Connect a wallet" | fork pass, `desktop-portfolio.png`; `WalletContainer`, `Portfolio` | Low |

## 3. Proposed compact IA

Five tabs, one per stakeholder job. Every basket-scoped screen keeps one basket selector, so nothing repeats ×5.

| Tab | Who | Contains | Moves in | Collapses | Removed |
| --- | --- | --- | --- | --- | --- |
| **Trade** (`/app`, `/app/b/[symbol]`) | Investor, Arbitrageur | List; basket page: header, chart, trade card, Inside, one-line fee reason | In kind stays a mode of the trade card | "Why this fee", money flow, FAQ into one "How it works" accordion; chart overlays into a menu | Short preview moves to the landing (Illustrative); fee ladder leaves this page |
| **Portfolio** | Investor, Arbitrageur, Curator | Holdings, LP positions, owed legs, refunds, curator fees | LP positions and Remove from Earn | Empty sections as one line each | none |
| **Earn** | LP | Compact pool list (fee, liquidity, seat state); a pool sheet for Add | Remove links to Portfolio and stays on the pool sheet | Money flow, pool details into the sheet | Per-card "Expert" badge and repeated exit copy |
| **Curate** | Curator | Basket selector, seat card, bid, break-even | none | Auction rules into a "How bidding works" accordion | none |
| **Protocol** | Keeper, Integrator | Basket selector; health, keeper actions, snippet for that basket; one shared fee ladder | Fee ladder (single copy) | Contracts, scenario simulator into accordions | Per-basket repetition |

Rules that apply everywhere: one demo label (the top bar pill, which opens an explainer sheet); exits are always one tap; code names (`poke`, `drip`) appear only next to a plain verb.

## 4. Wireframes

### Basket page (Trade)

```text
PHONE 375                              DESKTOP 1440
+---------------------------+          +--------------------------------------------------+
| Starr            [Demo v] |          | Starr  Trade Portfolio Earn Curate Protocol [Demo]|
+---------------------------+          +--------------------------------------------------+
| TECH  [C] Live            |          | TECH [C] Live                  | Buy | Sell     ||
| $900.00  -0.88% 1D        |          | $900.00 -0.88%  Swaps/Exits ok | You pay [100]  ||
| Swaps open . Exits open   |          | [1D 1W 1M 1Y]  [USD|Idx] [More]| ~ 0.1111 TECH  ||
| [1D 1W 1M 1Y] [More v]    |          | ~~~~~~~~~ chart vs SPY ~~~~~~~~ | Fee C 0.031%   ||
| ~~~~~ chart vs SPY ~~~~~  |          | ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ | Min 0.1105     ||
| TECH -0.88  SPY -0.72     |          | Inside: QQQ 56 NVDA 17 TSLA 28 | [  Buy  ]      ||
| Inside  QQQ NVDA TSLA  >  |          | > How it works (fee, flow, FAQ)| In kind >      ||
| > How it works            |          | LP? Earn on this pool >        |                ||
| LP? Earn >  Seat? Curate >|          | Seat? Curate this basket >     |                ||
+---------------------------+          +--------------------------------------------------+
| [   Buy   ] [  Sell  ]    |  <- one bar; tabs hide while it shows
+---------------------------+
```

### Earn

```text
PHONE                                  DESKTOP
+---------------------------+          +--------------------------------------------------+
| Earn   Exits never freeze |          | Earn . Exits never freeze . [?]                  |
| [?] How LP fees work      |          | Pool      Fee         Liquidity    Seat    [ ]   |
| TECH   C 0.031%  Open   > |          | TECH      C 0.031%    300k USDG    Open   Add >  |
| MEGA   B 0.013%  Open   > |          | MEGA      B 0.013%    402k USDG    Open   Add >  |
| CHIPS  C 0.031%  Open   > |          | CHIPS     C 0.031%    366k USDG    Open   Add >  |
| BALLAST A 0.010% Open   > |          | BALLAST   A 0.010%    114k USDG    Open   Add >  |
| MOONSHOT D 0.100% Open  > |          | MOONSHOT  D 0.100%    261k USDG    Open   Add >  |
| Your positions (2)  Remove|          | Your positions: 2 . Remove in Portfolio >        |
+---------------------------+          +--------------------------------------------------+
  row tap -> sheet: Add | Remove, range, amounts, money flow, details
```

### Curate

```text
PHONE                                  DESKTOP
+---------------------------+          +--------------------------------------------------+
| Curate  [TECH v]          |          | Curate [TECH v]                                  |
| Open seat . Floor 45/day  |          | +-----------------------+ +--------------------+ |
| Holder - . High bid -     |          | | Open seat             | | Bid  [ 45 ] USDG/d | |
| Bid [ 45   ] USDG/day     |          | | Holder -   Term -     | | Min 45 . +5% rule  | |
| [ Place bid ]             |          | | High bid - Floor 45/d | | [ Place bid ]      | |
| Break-even 145k/day  [==] |          | +-----------------------+ | Break-even [====]  | |
| > How bidding works       |          |                           +--------------------+ |
+---------------------------+          +--------------------------------------------------+
```

### Portfolio

```text
PHONE                                  DESKTOP
+---------------------------+          +--------------------------------------------------+
| Portfolio   Total ~116k   |          | Portfolio . Total ~116,750 USDG                  |
| Baskets                   |          | Baskets                  | LP positions          |
| TECH 25  ~22.5k  Sell Buy |          | TECH 25 ~22.5k Sell Buy  | TECH #42 in range Rem |
| MEGA 25  ~40.5k  Sell Buy |          | MEGA 25 ~40.5k Sell Buy  | Owed legs: none       |
| LP positions    none   >  |          | ...                      | Seat refunds: none    |
| Owed legs       none      |          |                          | Curator fees: none    |
| Refunds / fees  none      |          |                          |                       |
+---------------------------+          +--------------------------------------------------+
```

## 5. Prioritized changes

Each is one PR under 400 lines; the matching `test.fail` flips to a pass.

| # | Change | Fixes | Size |
| --- | --- | --- | --- |
| 1 | Open the phone trade sheet when `?side=` is present | P8 | S |
| 2 | Wrap the Short title and chip; keep MOONSHOT within 375px | P9 | S |
| 3 | Show Remove outside the Add disclosure on each pool | P5 | S |
| 4 | Protocol: one basket selector, one set of panels, one fee ladder; name regions per basket | P1, P2, P3 | M |
| 5 | Earn: compact pool list with a pool sheet for Add / Remove; drop repeated exit copy and badges | P4 | M |
| 6 | One demo label: keep the top bar pill, remove the floating badge, keep only the form-level reason | P6 | S |
| 7 | Hide bottom tabs while the phone Buy / Sell bar shows, or merge them into one bar | P7 | S |
| 8 | Chart: ranges plus a "More" menu for unit and overlays; rename the overlay "Index" | P10 | S |
| 9 | Move Short preview off the basket page to the landing | P11 | S |
| 10 | "How it works" accordion: fee reason, money flow, FAQ chips; ladder links to Protocol | P2, P13 | M |
| 11 | Plain verbs before code names; a glossary popover for LVR and grade bands | P13 | S |
| 12 | Buy success: "You hold N · View in Portfolio" | P14 | S |
| 13 | Basket page links "Earn on this pool" and "Curate this basket" | P18 | S |
| 14 | Portfolio: always list each section with a one-line empty state | P17 | S |
| 15 | Demo: let LP forms take input and simulate, like Buy; give the demo wallet a balance so Half / Max show | P12, P15 | M |
| 16 | Accept `/app/b/TECH` (symbol) and redirect to the address | P16 | S |

## 6. Status on `develop`

| # | Status | Where |
| --- | --- | --- |
| 1, 2, 3, 14, 16 | Done | `sell.spec.ts`, `navigation.spec.ts`, `earn.spec.ts`, `portfolio.spec.ts` pass |
| 4, 5 | Done | #404–#408; fee ladder only on Protocol (#418, #419) |
| 8 | Done | Chart: ranges, then a `More` toggle (`aria-expanded`) for unit and overlays; overlay "Index" renamed "Rebased to 100" |
| 9 | Done, differently | Short preview stays on the basket page, collapsed in a `<details>` disclosure |
| Protocol accordions | Done | Contracts and the scenario simulator are `<details>` disclosures, closed by default |
| Fee text | Done | `feeText` shows the exact fee everywhere, as the ladder does: 0.0127%, 0.031%, 0.01% |
| 7 | Done | The phone Buy / Sell bar sits flush on the bottom tabs and owns the safe-area inset when tabs hide; `basket.spec.ts` checks both stay usable |
| 10 | Done | Risk grade card, money flow and FAQ chips sit in one closed "How it works" `Disclosure`; the ladder is only on Protocol |
| 12 | Done | After a simulated or confirmed Buy / Sell the ticket reads "You hold N TECH · View in Portfolio" (demo applies the fill to the demo book); `buy.spec.ts`, `sell.spec.ts` |
| 13 | Done | "Earn on this pool" and "Curate this basket" under the trade card; both pass `?basket=`: Curate opens that seat, Earn opens that pool's Add panel and scrolls to it; `basket.spec.ts`, `earn.spec.ts` |
| 6 | Done | No floating badge: the data source chip (checking, fork live, fork offline) sits in the top bar beside the network pill; demo is labelled once, by the Simulation pill |
| 11 | Done | A `Glossary` line of `Hint` terms under the Earn, Curate and Protocol intros: grade, notch, NAV, seat, rent, in kind. Keeper actions already read plain verb, then code name ("Refresh grade" `poke`) |
| 15 | Done | Demo LP add / remove take input and simulate like Buy ("Simulated, no funds moved"), with Half / Max from the demo balances; the Buy / Sell ticket reads the same demo book, so its Half / Max show too; `earn.spec.ts`, `buy.spec.ts`, `sell.spec.ts` |
| Safe area | Done | The viewport sets `viewport-fit=cover`, so the `env(safe-area-inset-*)` rules apply; the body, top bars, bottom tabs, phone trade bar and sheet, and full-screen chart dialog pad the side and top insets so landscape content clears the notch; `navigation.spec.ts` |

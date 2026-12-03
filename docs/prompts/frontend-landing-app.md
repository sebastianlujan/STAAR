# STARR frontend: landing and app, implementation brief

You are a senior product engineer and motion designer working in the STARR repository at `.`. Build the STARR frontend in `web/`: a cinematic landing page that sells the technology commercially, and a simple, powerful app where each stakeholder (trader, LP, curator) does their job in a few clicks. It is for the Uniswap Hook Incubator (UHI11) competition. The deadline is **2026-12-03**, so ship the P0 scope first.

**Stack:**
- **TypeScript** (strict) and **Next.js 16**, App Router, per ADR-0005.
- **three.js** for the runtime 3D.
- **Blender** to author the 3D intro scene and its camera animation.

## 0. Ground rules

- **The repo is the source of truth.** Copy product facts from the files in section 1. If this brief and the repo disagree, the repo wins; flag the mismatch in your PR.
- **Honesty is non-negotiable:**
  - Every number on screen is either read from chain (the fork) or labelled `DEMO DATA`, `Illustrative` or `Placeholder`. A global data-source badge always shows which adapter is active.
  - Never claim any of these: a live mainnet deployment; that the protocol is audited (only the OpenZeppelin `BaseHook` base is audited); calibrated fees; a tradable basket token before the vault merges; guaranteed yields.
  - Anything designed but not built gets a **Coming soon** treatment (section 6.6), not a fake.
- **Long and Short.** The basket ticket offers both.
  - **Long** is a spot buy: live on the fork's reference pool, simulated in demo mode.
  - **Short** shows a preview and is marked **Coming soon** until the protocol ships the pieces in section 14. Never present a simulated short as executable.
  - STARR does not build its own perp engine.
- **Never name or describe any specific retail basket app.** Write "retail thematic basket apps".
- No emojis anywhere: UI, copy, commits, docs.
- Tickers and logos belong to their owners. Add a footer trademark notice and "Not investment advice".
- Ask the user only for blocking decisions, one question at a time.
- Load the relevant skills before each kind of work:
  - `design-taste-frontend` before UI
  - `dataviz` before charts
  - `figma:figma-use` (plus `figma:figma-generate-diagram`, `figma:figma-generate-design` and `figma:figma-generate-library` as needed) before any Figma call
  - `blender-scene` before any Blender work (you create this skill in Phase C)
  - the SDD workflow file `~/.claude/skills/_shared/sdd-orchestrator-workflow.md` before SDD

## 0.1 Code rules (strong, apply to every file)

- **The code is the comment.** Names, types and small functions explain intent. If a comment seems needed, rename or extract first.
- **Comments:** at most one line, and only for a *why* the code cannot show. No multi-line comments, no JSDoc blocks, no commented-out code, no section banners. When porting `web/grade-card/model.mjs`, drop its doc blocks and let names and types carry the meaning. The Blender bpy script follows the same rule.
- **Clean code, KISS, DRY:**
  - the simplest design that works
  - one source for each rule: grade, fee and freeze logic lives only in `domain/`, never duplicated in components
  - small pure functions, early returns, no clever one-liners
- **Single responsibility:** one reason to change per module, component and hook.
  - Presentational components render.
  - Containers wire.
  - Use cases orchestrate.
  - Adapters do I/O.
- **Dependency injection:**
  - use cases receive ports through their parameters
  - adapters are built only in `interface/composition.ts` (the manual composition root of ADR-0005) and reach the UI through one React context provider
  - no hidden singletons, no module-level clients, no `new` of infrastructure inside components or use cases
  - tests inject in-memory fakes
- **TypeScript:** strict mode, no `any`, discriminated unions for states (for example `live | freezing | frozen | cleared`), and zod-inferred types at the boundaries.

## 1. Read first (sources of truth)

- Protocol docs:
  - `README.md`
  - `SECURITY.md`
  - `docs/architecture.md`
  - `docs/risk-oracle.md`
  - `docs/adr/0001` through `0008`, especially 0005 (web architecture), 0006 (delivery), 0007 (hook fee policy) and 0008 (seat auction and rent)
- Product map. It is uncommitted, so its wording may change:
  - `docs/product/README.md (product-map worktree)`
  - `diagrams/01-what-is-starr.svg`, `02-multi-basket.svg`, `03-flows.svg`, `04-money-flows.svg`
- Code to reuse:
  - `web/grade-card/model.mjs` (pure, tested risk/fee/freeze math)
  - `web/grade-card/chain.mjs` (reads everything at one block)
  - `web/grade-card/model.test.mjs`
- Fork backend:
  - `ops/fork/serve.mjs` and `ops/fork/policy.mjs` (read-only `/rpc` allowlist, `/faucet`, `/config.json`)
  - `ops/fork/config.example.json` (chainId 466399, addresses, `baskets[]`)
  - `ops/fork/README.md`
- Contracts: `contracts/src/contracts/StarrHook.sol`, `StarrRiskOracle.sol`, `StarrSeatAuction.sol`, `FixedBasket.sol`.
  - Vault: `StarrBasketVault` on branch `feature/83-basket-vault` (unmerged).
  - Branch `feature/82-fee-rights` removes `setRate`, so write "manager fee up to 5 bps" and never promise rate changes.
  - Verify the hook's `getHookPermissions()` yourself.
- Visual references (read the images):
  - `Screenshot 2026-12-01 at 3.54.10 AM.png`: a surreal tiled hall with arched portals into space. This is third-party art: use it for mood only and never reproduce it.
  - `Screenshot 2026-12-01 at 9.27.33 PM.png`: hero, an arch framing a planet horizon, orbits, copper stairs.
  - `Screenshot 2026-12-01 at 9.31.33 PM.png`: hero plus the observatory workspace.
  - `Screenshot 2026-12-01 at 9.30.55 PM.png`: a Markets workspace with constellation basket icons.
- If the user attaches `STARR_Claude.txt`, `STARR_Source.zip` or `STARR_Standalone.html` (the observatory prototype export), take the exact CSS, hero art and fonts from it. Otherwise rebuild from section 8.

## 2. Product story (copy source; verify each line against section 1)

- **One line:** "Risk-priced liquidity for tokenized-stock baskets on Robinhood Chain."
- **Lead line (approved):** "Basket apps sell the story. STARR prices the risk."
- **Hero (design):** "Risk, in perspective. Fees, by design."
- **Brand:** STARR = "Stack on ARRs"; ARR = Adjusted Risk Rent. The brand is STARR; the repo folder is STAAR.
- **Problem:**
  - Retail thematic basket apps sell a story ("AI leaders") with no risk level anyone can check.
  - LPs on tokenized-stock pools charge the same flat fee in calm and in storms. Meanwhile they face LVR and adverse selection from informed arbitrageurs, which is worst at the market open and when feeds go stale off-hours. Feeds update on a 0.5% move or a 24h heartbeat (ADR-0003).
  - Basket curators have no skin in the game.
- **Solution:**
  - One ownerless onchain grade per basket sets two things: (1) the Uniswap v4 pool's swap fee, and (2) the rent floor for the basket's manager seat.
  - It fails closed: stale data stops swaps, and LPs can always withdraw.
  - ADR-0008's one-sentence story: "notch rises → LP fee and rent floor rise → rent lands in LP positions."
- **Secret sauce:**
  1. **Off the swap path.** The oracle computes; the hook only reads a stored grade.
  2. **Single-index model.**
     - EWMA moments (λ 0.97, bias-corrected).
     - Beta to SPY plus idiosyncratic risk, so diversification lowers fees and rent.
  3. **12 notches, A+ to D−,** in PRIIPs-style volatility bands.
     - Hysteresis: a worse grade applies at once; a better one waits 5 days.
  4. **Verified inputs.** The contract owns the sampling cursor, and keepers pass Chainlink round hints that are verified, not trusted.
  5. **Adjusted Risk Rent.**
     - The grade sets the curator seat's rent floor.
     - Rent drips hourly to in-range LPs.
     - With no seat holder, the 5 bps manager fee goes to LPs.
  6. **No owner after deploy** (`test_Deploy_LeavesNoWorkingAdmin`). Built on OpenZeppelin uniswap-hooks `BaseHook` 1.1.1.
- **Key numbers.** All are placeholders until the LVR study; label them so.
  - LP fee = 500 + 500 × notch pips, so 0.05% (A+) to 0.60% (D−). A = 0.10%, C = 0.40%, D = 0.55%.
  - Volatility bands:

    | Annualized vol | Grade | Base notch |
    |---|---|---|
    | under 12% | A | 1 |
    | 12-20% | B | 4 |
    | 20-30% | C | 7 |
    | 30% and up | D | 10 |

    Fewer than 30 samples adds one notch.
  - Hysteresis is 5 days (432,000 s). Sampling runs each weekday at 21:05 UTC.
  - Manager fee is at most 5 bps.
  - Rent floor = 10 USDG × (notch + 1) per day.
  - Auction: 15 minutes; each bid must beat the last by +5%; a bid in the last 5 minutes extends the end by 5 minutes. A term is 1 day. One drip pays at most 1 hour of rent.
  - Freeze triggers:
    - no poke, or a feed older than 25h (73h from Saturday to Monday)
    - sampling more than one weekday behind
    - a paused token
    - a basket that was never poked

    While frozen, swaps revert and removing liquidity always works.
  - Curator break-even daily volume = 2,000 × daily rent.
- **Status:**
  - Built and tested on a fork with a real PoolManager:
    - hook (fee by notch, freeze, manager fee)
    - oracle (sampling, EWMA, grade, hysteresis, freeze)
    - seat auction, rent drip, unseated fee to LPs
    - 106-day real-data replay, fork demo, grade card
  - Not built yet:
    - basket vault (coded on a branch, unmerged)
    - factory and multi-basket shelf
    - keeper bot and incentives
    - distance-to-default notch
    - fee calibration
    - live deploy on chain 4663
  - Today's pool is SPY/USDG, and its fee follows the QQQ/NVDA/TSLA basket grade. Call it the "reference pool" wherever it appears.

## 3. Stakeholders: segment everything by them

| Persona | Job | Landing message (draft) | App surface | Protocol actions | Status |
|---|---|---|---|---|---|
| Trader / investor | Go long or short a graded basket at a fee that matches its risk | "A fair fee in calm markets. Protection in storms." | Markets, Basket page | Long: swap via the v4 router, paying the LP fee by grade plus at most 5 bps. Short: borrow and sell (section 14) | Long built (reference pool); basket token and Short Coming soon |
| LP | Earn more when risk is higher, exit anytime | "Paid for the risk you carry. Exits never freeze." | Earn | PositionManager add/remove; earns LP fee + rent + unseated fee | Built |
| Curator (seat manager) | Run a basket's seat: pay rent, earn the manager fee | "Skin in the game, priced by the grade." | Curate | `bid()` at or above `minRent(notch)`, then `settle()`, `withdrawRefund()`; earns ERC-6909 claims | Built |
| Keeper (anyone) | Keep the data fresh | "Anyone can keep the lights on." | Observatory | `sample(hints)`, `poke(basket)`, `drip()` | Built; bot and rewards Coming soon |
| Integrator | Show a risk badge | "One call: `riskOf(basket)`." | Landing, Observatory | `riskOf(basket)` | Built |
| Arbitrageur | Mint and redeem at NAV | - | Basket page tab | vault `mint`/`redeem` | Coming soon |

## 4. Workflow (run in this order)

**Phase A: Understand.** Read section 1. Confirm the built/planned status of every feature in sections 3 and 6 from the code, not from this brief. Write a one-page summary in the SDD proposal.

**Phase B: Simplicity pass, run by a separate sub-agent.** Spawn one fresh agent that is not the implementer. Give it sections 2-3 and the source files. Its job is to find everything that is hard for a normal user to understand and make it feel simple and magic, without hiding the logic. It returns:

1. A **concept-to-surface table.** One row per concept, with these columns:
   - plain name
   - one-sentence explanation in the observatory metaphor
   - where it appears in the UI
   - what is shown by default and what hides behind a "Why?" drawer
   - microcopy

   It must cover these concepts:
   - grade and notch
   - volatility bands
   - EWMA and beta
   - the single-index model
   - hysteresis
   - freeze, including the stored flag versus the live condition (states live / freezing / frozen / cleared from `stateOf`)
   - poke
   - sampling and round hints
   - dynamic fee override
   - manager fee and ERC-6909 claims
   - unseated fee
   - seat auction (increment, anti-snipe extension, term)
   - ARR rent floor
   - drip
   - in-range liquidity
   - the reference pool versus the basket token
   - Long versus Short: a short is borrowing and selling, with max LTV, borrow cost and a liquidation level
2. **Simplification rules.** Seed examples, which the agent should refine:
   - Show the letter grade, never the notch number.
   - "Upgrades take 5 days to land; downgrades are instant."
   - Frozen becomes "Paused for safety · LP exits open".
   - Poke becomes a "Refresh grade" button anyone can press.
   - ARR becomes "Rent paid to LPs".
   - Drip becomes "paid hourly".
   - ERC-6909 claims become "fees you can claim".
   - Every fee gets an inline "Why 0.40%? This basket moves like a C." explainer.
3. The three moments that should feel like magic, and how the UI earns them.

Feed its output into the copy, the FAQ and the Figma LLD.

**Phase C: Design before code.**

0. **Blender skill.** Create a `blender-scene` skill with the `skill-creator` skill, in the repo at `.claude/skills/blender-scene/SKILL.md` so it is versioned with the scene. It must teach:
   - **Install check:**
     - binary: `/Applications/Blender.app/Contents/MacOS/Blender`, version 5.0.1, not on PATH
     - always run headless: `"$BLENDER" --background --factory-startup --python <script> -- <args>`
     - never open the GUI from the agent
   - **Source of truth:**
     - a versioned bpy script, `web/scene/blender/build_observatory.py`, builds the whole scene from code (diffable, regenerable)
     - the `.blend` file is a gitignored by-product
     - never hand-edit the exported GLB
   - **Conventions:**
     - metric units; apply transforms before export; Y-up on export
     - 30 fps
     - one action named `Intro` of at most 7 s, keyed to the storyboard in section 5.1
   - **Naming contract with three.js:**

     | Node | Purpose |
     |---|---|
     | `IntroCam` | animated camera |
     | `HeroAnchor` | empty: the final camera target |
     | `Arch_*` | arches |
     | `Tiles` | tiled hall |
     | `Stairs` | copper staircase |
     | `Planet` | planet |
     | `Moon` | moon |
     | `Ribbon` | mesh along a curve whose last points match the chart path |
     | `RibbonEnd` | empty at the hand-off point |

   - **Look:**
     - palette from the section 8 tokens
     - bake the hall's soft lighting into lightmaps (Cycles bake) so the runtime stays cheap
     - keep materials simple PBR plus emissive; no Blender-only shader nodes, since glTF drops them
     - mood references only, never copied art
   - **Export:**
     - glTF 2.0 binary through `bpy.ops.export_scene.gltf`: GLB, cameras, animations and custom props on, selected collection only
     - check the exporter's option names against the Blender 5.0 docs before use
   - **Optimize:**
     - `pnpm --filter web exec gltf-transform optimize in.glb web/public/scene/observatory.glb --compress meshopt --texture-compress webp`
     - budget: at most 1.5 MB GLB and at most 150k triangles
     - check with `gltf-transform inspect` and `gltf-transform validate`
   - **Poster:** render the final frame with Eevee to `web/public/scene/poster.webp` at 2560×1440, then make a 1280 px variant. This is the reduced-motion / no-WebGL fallback.
   - **One command rebuilds everything:** a `pnpm --filter web scene:build` script runs Blender, optimize and the poster render.
1. **SDD.** Run the user's SDD workflow (`sdd-init` if the repo has none, then `sdd-new web-frontend` / `sdd-ff`) to produce the proposal, spec, design and tasks. The tasks map 1:1 to the PR slices in section 11.
2. **ADR-0009 "Web frontend: landing and app"** in `docs/adr/`, indexed in `docs/adr/README.md`:
   - **Context.**
   - **Decision:**
     - the Next.js app from ADR-0005 also serves the UI, amending its "pages, CSS and public/ removed" line
     - the layers
     - fork and demo adapters
     - three.js + GSAP
     - lightweight-charts
     - the honesty labelling
   - **Options considered:**
     - continuing the vanilla prototype versus Next.js
     - plain `three` versus react-three-fiber
     - chart libraries
     - wagmi versus bare viem
   - **Consequences.**
3. **Figma.** Work in https://www.figma.com/design/7atjMu8b9O9q7O1WPpd3wu/Startup-World-Cup--Copy---Copy-?node-id=0-1&p=f&t=ElQMsOsQ9Bug2Fs7-0. It is a copy of an unrelated template.
   - **Clean it first.** List its pages and frames to the user and get one confirmation, then remove all template content. This is destructive, so do not skip the confirmation.
   - Then create these pages:

     | Page | Contents |
     |---|---|
     | `00 Cover` | Cover |
     | `01 HLD` | System context: personas → web app → fork RPC proxy or Robinhood Chain RPC → oracle, hook, seat auction, basket/vault, PoolManager, Chainlink feeds. Data and money flows, trust boundaries. |
     | `02 LLD` | Web layers and the dependency rule; ports and adapters. Atomic component tree. Sequence diagrams: live NAV polling, quote → swap, bid → settle → drip, freeze propagation. State machines: freeze states, grade hysteresis, data-source selection. |
     | `03 Design system` | Tokens, type, symbol, constellations, ticker orbs, chart styles, components with all states |
     | `04 Landing` | Desktop 1440 and mobile 390 frames per section |
     | `05 App` | Markets, Basket, Earn, Curate, Observatory. States: normal, frozen, pending upgrade, Coming soon, loading, error. |
     | `06 Motion` | Intro storyboard keyframes (renders exported from Blender) and the transition specs |

   - Link the Figma node URLs from the ADR and the SDD design.

**Phase D: Implement** in the chained PRs of section 11.

**Phase E: Verify** against section 12. Then update the SDD design, ADR-0009 and Figma to match what shipped.

## 5. Landing page

**Navbar** (sticky, glass over the scene):
- Left: STARR symbol + "starr".
- Center links:
  - Product
  - How it works
  - **Hooks**: a small mega-menu listing each hook callback, plus "Not hooked: liquidity", each linking to an anchor in the Hooks section
  - For you (Traders, LPs, Curators)
  - FAQ
- Right: the primary **App** button → `/app`.
- Mobile: a sheet menu.

**Concept.** "The Observatory": architectural surrealism + celestial cartography + contemporary financial design. Each section is a numbered **Plate** in a fine-art exhibition catalogue: museum-label captions in tracked small caps, editorial serif headlines, SF-startup precision underneath.

**Sections, in order:**

0. **Intro scene.** three.js, section 5.1.
1. **Hero.**
   - Headline: "Risk, in perspective. Fees, by design."
   - Subline built around "Basket apps sell the story. STARR prices the risk."
   - CTAs: "Open the app" and "See how it works".
   - Caption: "Built on Uniswap v4 hooks · Robinhood Chain · Fork-tested".
   - The hero background is the settled intro scene, with the live index line handed off from it.
2. **Plate I: The pain.** For investors (no checkable risk) and for LPs (flat fee versus volatility spikes, LVR at the open, stale feeds). Visual: a flat fee line against spiking volatility, with the LP's loss shaded.
3. **Plate II: The solution.** One grade, two jobs (swap fee + seat rent floor). Fails closed, exits always open.
4. **Plate III: How it works.** An interactive product story: a scroll-pinned frame of the **real app components**, not a screenshot, stepping through:
   1. Pain: a flat-fee pool bleeding at the open.
   2. Observe: Chainlink rounds for QQQ, NVDA, TSLA and SPY on the weekday grid; EWMA moments update; beta to SPY.
   3. Grade: vol 24% → C; the ring sweeps to C.
   4. Fee: the hook overrides the fee to 0.40%; the ticket shows "LP fee 0.40% · 4.00 USDG on 1,000".
   5. Storm and calm:
      - vol 65% → D at once (0.55%)
      - vol 5% → A pending
      - a time-lapse of 5 days → A
   6. Freeze and payoff:
      - a stale feed → Refresh → paused, "LP exits open"
      - resolve → resume
      - the rent-to-LPs counter ticks

   Numbers come from the domain functions, never hard-coded. Navigate by scroll or step dots. Under reduced motion, show static steps.
5. **Plate IV: The secret sauce.** Six cards from section 2, each with a one-line "why it matters" for money.
6. **Plate V: Hooks.** An interactive Uniswap v4 swap lifecycle; click a node to expand it:
   - `beforeInitialize`: accepts only the configured pool key with the dynamic-fee flag.
   - `beforeSwap`: reads the stored grade. It returns the notch fee with `OVERRIDE_FEE_FLAG`, or reverts `StarrHook_Frozen`.
   - `afterSwap` + `afterSwapReturnDelta`: the manager fee (at most 5 bps) on the unspecified currency, minted as ERC-6909 claims to the seat holder. With no seat holder, it is escrowed and dripped to in-range LPs.
   - **Not hooked:** add/remove liquidity, so exits never block. `beforeSwapReturnDelta` is off: no NoOp surface.

   An animated "swap packet" travels the lifecycle. Mention the OpenZeppelin `BaseHook` base.
7. **Plate VI: Choose your seat.** Tabs for Trader, LP and Curator, plus rows for "Anyone: keeper" and "Integrators". Each shows what you do, what you pay or earn, the contract calls behind it, and a deep link into the app.
8. **Plate VII: The shelf.** Baskets as constellations. The real reference basket QQQ·NVDA·TSLA, plus the illustrative TECH (C), DEFN (A) and HBETA (D) from the product map, marked "Illustrative · Coming soon".
9. **Proof and status.**
   - The built-vs-coming-soon table.
   - The 106-day real-data replay, tests, `SECURITY.md`, and the OpenZeppelin base.
   - The honest gaps: unaudited, placeholder fees.
10. **FAQ** (accordion, keyboard accessible). Answers come from the sources and the Phase B copy:
    - What is STARR?
    - Can I buy a basket today?
    - Who sets the fee?
    - What happens when markets close or data goes stale? Can I always withdraw?
    - Why does a better grade take 5 days?
    - What is a seat, and who earns the rent?
    - What does a trader pay?
    - Is there long/short or leverage? (No.)
    - Is it audited?
    - Which chain, and is it live?
    - Are the fees final?
11. **Final CTA + footer.** "Stack on ARRs." GitHub and docs links, trademark notice, "Not investment advice", data disclaimer.

### 5.1 Intro scene (three.js)

Feel: safe, quiet, museum-like, then awe. Duration: at most 7 seconds. It plays once per session (sessionStorage) and can be skipped with the "Skip intro" button, Esc, scroll or click.

1. **0.0-1.5 s.** A softly lit hall of pale petroleum-teal ceramic tiles (procedural grid shader), symmetric, with gentle fog. A monumental arch ahead. Slow dolly.
2. **1.5-3.5 s.** The camera glides through the arch. A starfield and thin orbital lines appear. A planet horizon with an ice-blue atmosphere rim rises, a small moon hangs above, and a copper staircase climbs into the void on the right.
3. **3.5-5.5 s.** A winding ivory ribbon (a surreal path) unspools from the arch toward the planet, then straightens into the basket's index line, with tiny copper stars where the grade changed.
4. **5.5-7 s.** The camera settles into the hero composition (arch, planet right, stairs) and the page slides down. The canvas translates up as the hero copy rises. The ribbon hands off to the hero's DOM/SVG index line at the same screen position.

After the intro, the scene stays as the hero background: subtle pointer and scroll parallax; the render loop pauses when the scene is off-screen or the tab is hidden.

Technical:
- **Authoring in Blender** (the `blender-scene` skill): the hall, arches, tiles, stairs, planet, moon, ribbon and the `IntroCam` animation come from `web/scene/blender/build_observatory.py` and export to `web/public/scene/observatory.glb`.
- **Runtime in three.js:**
  - plain `three` (no react-three-fiber), in one TypeScript client component
  - loaded with `dynamic(..., { ssr: false })` after first paint; the hero text renders immediately and is the LCP
  - `GLTFLoader` + `MeshoptDecoder` load the GLB
  - an `AnimationMixer` plays the `Intro` clip on `IntroCam`
  - a GSAP timeline scrubs the mixer's time, so Skip jumps to the end
- **Stays procedural at runtime, for crispness and size:**
  - the starfield (`Points`)
  - the planet's fresnel atmosphere shader
  - thin orbit lines
- **Hand-off:** `RibbonEnd` is projected to screen space, so the DOM/SVG hero chart line starts at exactly that pixel.
- **Rendering budget:** optional low-strength `UnrealBloomPass`; DPR capped at 1.5; at most about 60 draw calls.
- **Scroll:** ScrollTrigger drives the hand-off and the slide down.
- **Fallback:** with no WebGL, or with `prefers-reduced-motion`, show the Blender-rendered `poster.webp` and no autoplay.
- Originality: borrow only the mood of the tiled-portal reference (tiles, arched portals, a path into space, a warm sun). Never its composition, objects or characters.

## 6. App (`/app`)

**Shell:**
- Top bar: symbol · Markets · Earn · Curate · Observatory.
- Data badge: `FORK LIVE` or `DEMO DATA`.
- Network pill (Robinhood Chain · fork).
- Wallet button (P1).
- Mobile: a bottom tab bar.

### 6.1 Markets (`/app`): the basket shelf

Each row or card shows:
- constellation glyph, name and code
- constituent ticker orbs (logos)
- index NAV, 24h change and a sparkline
- grade badge (serif letter, band color)
- LP fee now
- status: Open / Paused / Upgrade pending
- seat rent per day

Filter by grade band; sort by grade, fee or change. The table density follows Pendle-style markets tables, and asset clarity follows Ondo-style lists.

### 6.2 Basket (`/app/b/[id]`): the core screen

Robinhood calm with a Hyperliquid layout.

- **Header:**
  - name and constellation
  - a big NAV number as an odometer, with the change (absolute and %)
  - a status chip from `stateOf`
  - when an upgrade is pending: "Grade A pending · fee drops to 0.10% in 3 days"
- **Chart** (center):
  - the live index, normalized to 100 at the window start, togglable to USD NAV
  - ranges 1D 1W 1M 3M 1Y ALL
  - crosshair scrub updates the header
  - grade-band background shading
  - copper markers at grade changes, frost bands over paused periods
  - overlays: Index | LP fee (step line) | Constituents
- **Ticket** (right; a bottom sheet on mobile):
  - A **Long | Short** toggle in Hyperliquid style: Long in ice, Short in copper.
  - **Long:** Buy, with an amount in USDG. An open long closes with Sell, from the position row.
  - **Short:** a preview calculator labelled `Illustrative` (P&L if the index moves ±X%, borrow cost and max LTV by grade, liquidation level). The CTA is disabled and marked "Coming soon". Its state comes from the short port's capability (section 14), never from a hard-coded flag.
  - Common to both:
  - quote rows: You receive · LP fee (grade, %) · Manager fee (at most 0.05%) · Price impact · Min received
  - CTA: in demo mode, "Simulate buy"; on the fork, a real swap on the reference pool (P1)
  - when paused: the ticket frosts and the CTA disables with the reason, plus "LP exits stay open"
  - a "Mint / Redeem at NAV" tab marked **Coming soon** (vault)
- **Below:**
  - "Inside the basket": allocation versus risk contribution, via `weightsOf`/`contributionsOf`/`sharesOf` (keep the prototype's panel)
  - "Why this fee": vol, beta, samples, band, grade
  - grade history timeline
  - activity (P1)

### 6.3 Earn (`/app/earn`): LP

- Per pool:
  - TVL and the LP fee now
  - an **APR breakdown** stacked bar (swap fees + rent to LPs + unseated manager fee) labelled "estimate", in a Pendle/Ethena-style breakdown tooltip
  - a live "rent paid to LPs" counter and the next-drip countdown (hourly)
  - the guarantee badge "Exits never freeze"
- Add/remove liquidity:
  - P0: a simulated estimate
  - P1: through PositionManager on the fork
  - include an in-range indicator: "Rent reaches active liquidity only"

### 6.4 Curate (`/app/curate`): seat manager

- **Seat card:**
  - holder and term countdown (1 day)
  - manager fee (at most 5 bps)
  - auction status: time left, extension rule, high bid
  - the floor `minRent(notch)` = 10 × (notch + 1) USDG/day
- **Bid form** (P2 on the fork): the amount must be at least max(floor, 1.05 × high bid), with a preview and refund withdrawal.
- **Break-even calculator:** volume needed = 2,000 × rent, with a volume slider → P&L per day.
- **Copy:** "The riskier the basket, the more a curator pays LPs to run it."

The auction is **built**. Do not mark it Coming soon.

### 6.5 Observatory (`/app/observatory`): transparency

An Ethena-style transparency dashboard plus a port of the prototype:
- **Oracle health:** per-leg feed age versus max age, samples, last sampled weekday, freeze reasons (`frozenReasons`/`reasonText`), stored flag versus live state.
- **Grade inputs** and the scenario simulator (vol slider, history, apply snapshot, advance 5 days, simulate refresh), with the prototype's semantics.
- **Fee ladder:** 12 columns.
- **Keeper panel:** "Anyone can call" `sample`/`poke`/`drip`.
  - P0: read-only status
  - P2: fork buttons
  - keeper rewards: Coming soon
- **Integrator snippet:** `riskOf(basket)` with viem.

### 6.6 Coming soon pattern

A muted copper "Coming soon" chip, one line on what the feature will do, and a link to its ADR or issue. Controls stay visible but inert, so judges see the roadmap inside the product.

Each port exposes `capability(): 'unavailable' | 'preview' | 'live'`, and the Coming soon chip renders from that value. DRY: one rule, so the flip to live happens only in the adapter.

It applies to:
- Short (section 14)
- the basket token (mint/redeem)
- the factory and the other baskets
- keeper bot and rewards
- distance-to-default
- calibrated fees
- the live 4663 deploy

## 7. Live index per vault

- **Definition.** NAV(t) = Σ units_i × price_i(t). The domain keeps BigInt WAD; convert to Number only at the view edge. For the reference basket (1 unit each), NAV = P_QQQ + P_NVDA + P_TSLA. The chart shows NAV normalized to 100, like an ETF, with USD in the tooltip.
- **Fork adapter (truth):**
  - Read basket `legs()` and each leg's feed `latestRoundData` through the `ops/fork/serve.mjs` `/rpc` proxy, with addresses from `/config.json`.
  - Poll every new block or every 10 s.
  - Port the read logic of `web/grade-card/chain.mjs` to viem.
  - History: walk back Chainlink rounds per leg with `getRoundData`. The history exists on 4663, as `contracts/test/integration/Replay.t.sol` replays 100+ days. Cache it per range.
  - Equity feeds update on a 0.5% deviation or a 24h heartbeat, so between updates show "Updated Xm ago". Never invent ticks.
- **Demo adapter** (labelled `DEMO DATA`):
  - A seeded, deterministic single-index simulation consistent with the model: r_M ~ N(0, σ_M²), r_i = β_i·r_M + ε_i.
  - Start prices: QQQ 500, NVDA 150, TSLA 250, with SPY as the market.
  - 1 s ticks.
  - Market-hours aware: when closed, a flat line and a "Market closed" chip.
  - Scenario injection (storm, stale feed) for the Plate III story.
- **Chain IDs.** Mainnet is 4663; the local fork is 466399. The grade card hard-checks 4663, so accept the chainId that `/config.json` declares.

## 8. Design system

- **Tokens:**

  | Token | Value | Use |
  |---|---|---|
  | `--bg` | `#051e25` | background |
  | `--surface` | `#092b33` | surface |
  | `--surface-2` | `#0c323b` | raised surface |
  | `--ink` | `#f2efe6` | text (ivory) |
  | `--muted` | `#a1bbc1` | secondary text |
  | `--faint` | `#76959f` | faint text |
  | `--line` | `rgba(169,217,229,.18)` | lines |
  | `--ice` | `#b5e2ec` | primary action |
  | `--copper` | `#e2a575` | UI accent |
  | `--green` | `#a9d9c1` | up |
  | `--red` | `#f2aaa0` | down |

  Solar orange appears only as rare accents.
- **Grade colors:** A `#b5e2ce`, B `#b5e2ec`, C `#e5c69d`, D `#e7a084`.
- **Type:** Noto Serif Display for headlines, grade letters and big numbers; Open Sans for the UI. Load both with `next/font`. Tabular numerals everywhere; mono for addresses.
- **Symbol.** A star / paper plane: the blue half (`#A9D9E5`) and the orange half (`#C66B3E`) are the same wing reflected, with one constant-width gap. Keep this geometry exactly:
  ```svg
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><path id="wing" d="M1.32 -0.035 L0.309016994375 -0.259513988290 L0.309016994375 -0.986056516295 L-0.118033988750 -0.398271264003 L-0.809016994375 -0.622785252292 L-0.381966011250 -0.035 Z"/></defs><g transform="translate(229 273) rotate(-18) scale(180)"><use href="#wing" fill="#A9D9E5"/><use href="#wing" fill="#C66B3E" transform="scale(1 -1)"/></g></svg>
  ```
- **Constellations.** Each basket's identifier is generated from its constituents: one star per leg, star size by weight, a fixed line order.
- **Ticker orbs.** Each asset is a small planet sphere (radial gradient plus inner shadow) with its logo rendered in monochrome ivory on top.
  - Logos are local SVGs in `web/public/logos/`, with their sources listed in `LOGOS.md`; fall back to a monogram.
  - Tickers: QQQ, NVDA, TSLA, SPY, USDG, plus the constituents of any illustrative basket.
- **Charts:**
  - one 1.5 px line in ice on petroleum, with an 8% area fade
  - no gridlines except a faint baseline
  - copper event markers; grade-band shading at 4%
  - serif only for the big number
- **Inspiration.** Borrow patterns only, never branding:
  - **Robinhood:** one big number, one line, range tabs, scrub-to-inspect, a sticky Buy/Sell, plain words.
  - **Hyperliquid:** chart center, ticket right, activity below; an instant toggle; keyboard-first, tabular density.
  - **markets.xyz:** the user referenced it. Review it if reachable and borrow only what fits.
  - **Ondo Finance:** tokenized-stock asset pages with market-hours and backing status, logos, links to proofs.
  - **Pendle:** markets tables with yield columns, APY breakdown tooltips, term countdowns.
  - **Ethena:** a transparency dashboard with live composition, yield history and revenue counters.

## 9. Motion and dopamine

- **Principles:**
  - Every interaction answers within 100 ms.
  - Motion explains a state change (grade, fee, pause) and never decorates noise.
  - Durations: 150-300 ms for UI, 600-1,200 ms for storytelling. Use an out-expo ease for entrances.
  - One signature moment per screen.
- **Patterns:**
  - Odometer digits on ticks, with a brief glow: ice for up, copper for down.
  - A grade change sweeps the ring segment and crossfades the letter. The fee chip counts up.
  - Pausing: frost creeps over the ticket while the exit button stays bright.
  - The chart line draws in; crosshair scrubbing snaps to points.
  - Headlines rise from a mask with staggered timing.
  - Primary buttons get a magnetic hover.
  - After a buy or bid succeeds, the symbol folds and launches like a paper plane.
- **Restraint:** no confetti, no bounce, no sound.
- **Accessibility:**
  - Reduced motion disables autoplay and parallax and swaps animations for fades.
  - Price changes are announced only on focus or request, never as aria-live spam.
  - Everything is keyboard reachable with a visible focus ring. Contrast meets AA.

## 10. Architecture

Follow ADR-0005: Next.js 16 (App Router) + TypeScript in strict mode + vitest + viem + zod, clean architecture, a manual composition root. All app code is TypeScript (`.ts`/`.tsx`); the only exception is the Blender bpy script, which is Python. Leave `web/grade-card` untouched and keep its tests passing.

```
web/
  package.json  next.config.ts  tsconfig.json  vitest.config.ts
  scene/blender/     build_observatory.py (bpy, source of truth for the 3D scene)
  public/            scene/observatory.glb, scene/poster.webp, logos/, og image
  src/
    app/             thin routes only: (landing)/page.tsx, app/layout.tsx, app/page.tsx,
                     app/b/[id]/page.tsx, app/earn, app/curate, app/observatory
    domain/          pure TS, no I/O, BigInt WAD: grade, fee, risk, freeze, nav, time
                     (ported from web/grade-card/model.mjs with its tests)
    application/     ports (MarketData, Risk, Pool, Seat, Trade, ShortMarket) + use cases (watchBasketNav,
                     getBasketHistory, getBasketRisk, quoteSwap, getLpYield, getSeatState, simulateScenario)
    infrastructure/  fork/ (viem client, ABIs generated from contracts/out, readers),
                     demo/ (seeded single-index market + scenario engine),
                     config.ts (zod-validated /config.json, isAllowedRpcUrl)
    interface/
      ui/atoms|molecules|organisms   presentational: props in, events out, no fetching
      containers/    hooks that connect use cases to presentational components
      scene/         three.js intro + hero background (client only)
      motion/        GSAP helpers, reduced-motion guard
      composition.ts manual root: fork adapters when /config.json + RPC answer with the
                     expected chainId, otherwise demo adapters; exposes the data badge state
```

- **Dependency rule:** `app → interface → application → domain`. Infrastructure implements the application ports. Domain imports nothing.
- **Allowed dependencies:** next, react, typescript, viem, zod, three (with its `GLTFLoader` and `MeshoptDecoder` addons), gsap (ScrollTrigger), lightweight-charts (keep its attribution), vitest, and `@gltf-transform/cli` as a dev dependency. Justify anything else in its PR.
  - No UI kit or CSS framework: use CSS Modules and tokens.
  - Use wagmi only if P1 wallet work proves bare viem `custom(window.ethereum)` insufficient.
- **Dependency policy:** pnpm enforces `minimumReleaseAge` of 7 days and `trustPolicy: no-downgrade`, so pick versions published at least 7 days ago. Pin exact versions and commit the lockfile.
- **Security:**
  - a strict CSP like `web/grade-card/index.html`
  - an RPC allowlist (`isAllowedRpcUrl`)
  - zod at every boundary
  - no secrets in client code
  - nothing beyond the proxy's allowlist
- **Performance budgets:**
  - Landing LCP under 2.5 s with the intro on.
  - three.js and GSAP load after first paint.
  - Landing JS, excluding three, at most 200 KB gzipped.
  - The intro holds 60 fps on a 2020 MacBook Air and degrades (fewer stars, no bloom) below 45 fps.

## 11. Delivery

- **Gitflow (ADR-0006):**
  - one GitHub issue per slice, or an epic with sub-issues
  - branches `feature/<issue>-<slug>` from `develop`, PRs into `develop`, squash merge
  - conventional commits
  - no AI attribution in commits, PRs or issues
- **CI caps 400 changed lines per PR and per commit** (lockfiles excluded), so ship chained PRs:
  0. docs: ADR-0009 + SDD artifacts + this prompt. Also open the section 14 protocol issue and hand it off.
  1. chore(web): scaffold Next 16, tokens, fonts; change the CI `web` job to pnpm install + vitest + next build.
  2. feat(web): port the domain + NAV + tests.
  3. feat(web): fork and demo adapters, composition root, data badge.
  4. feat(web): atoms and molecules: Button, Badge, GradeBadge, GradeRing, TickerOrb, Constellation, Odometer, Sparkline, StatusPill, ComingSoon.
  5. feat(web): landing shell: nav with App button and Hooks menu, hero, Plates I-II.
  6. feat(web): Plate III, the interactive story.
  7. feat(web): Plates IV-VII, proof, FAQ, footer.
  8. feat(web): Blender scene. Covers the `blender-scene` skill, `build_observatory.py`, the `scene:build` script, plus the GLB and poster. The binaries do not count as lines.
  8b. feat(web): three.js intro player (GLTFLoader + AnimationMixer + GSAP), hand-off, poster fallback.
  9. feat(web): app shell + Markets.
  10. feat(web): Basket page: live chart + ticket (Long live or demo; Short as preview + Coming soon through the capability).
  11. feat(web): Earn + Curate read views.
  12. feat(web): Observatory port.
  - P1: real swap on the reference pool on the fork (UniversalRouter/Permit2); LP add/remove via PositionManager.
  - P2: seat bid/settle/refund; keeper buttons.
- **If time runs short,** ship in this order: 0, 1, 2, 3, 5, 9, 10, 6, 8, 8b, 7, 11, 12. If Blender work stalls, ship 8b against the poster alone; the landing must never depend on the GLB to render. The demo must work against `ops/fork`, and also in demo mode with no RPC.

## 12. Acceptance criteria

- **Domain tests** reproduce the prototype checks:
  - start state: C, vol 24%, fee 0.40%
  - 2,500 USDG × 0.40% = 10 USDG
  - vol 65% → D at once; then 5% → pending; +5 days → A
  - lag → refresh → frozen; resolve → cleared; refresh → live

  The `web/grade-card` tests pass unchanged.
- **NAV and demo tests:** NAV with WAD rounding is unit-tested; the demo generator is deterministic for a given seed.
- **Code rules:** both of these return nothing:
  - `rg -nU '^\s*//.*\n\s*//' web/src web/scene` (two consecutive comment lines)
  - `rg -n '/\*' web/src` (block comments)

  No `any` appears in `web/src`. Use cases are tested with injected fakes only.
- **3D scene:**
  - `pnpm --filter web scene:build` regenerates the GLB and the poster from the bpy script in one command
  - the GLB passes `gltf-transform validate`, is at most 1.5 MB, and contains every node in the naming contract
- **Landing:**
  - the intro plays once, can be skipped, and is static under reduced motion
  - "App" goes to `/app`
  - Hooks menu items scroll to the right callback
  - the FAQ works by keyboard
  - no horizontal overflow at 360 px
  - Lighthouse accessibility score of 95 or more
- **App:**
  - Markets → Basket works, and the quote updates live
  - the paused scenario disables Buy, shows the reason and keeps "LP exits open"
  - the Short tab shows an `Illustrative` preview with a disabled "Coming soon" CTA, driven by `ShortMarketPort.capability()`
  - the section 14 GitHub issue exists and is linked from ADR-0009
  - chart ranges and scrub work
  - the data badge tells the truth
  - every planned feature shows Coming soon
- **Fork:** with `ops/fork` running, the Basket page's grade and fee equal the grade card's for the same hook.
- **Docs and design:**
  - each PR carries screenshots (desktop and mobile)
  - the Figma pages exist and match what shipped
  - SDD tasks are checked off, and ADR-0009 is merged

## 13. Out of scope

- A native perp engine.
- Leverage beyond what a lending market's loan-to-value (LTV) limit allows.
- Executable shorts before section 14 ships.
- Hindsight backtests ("if you had invested").
- Points, a token, a fiat onramp, push notifications.

## 14. Long/Short: council verdict and notes for the protocol (backend) agent

**The user decided:** the app will offer Long and Short for each basket. A council of experts weighed it:

| Voice | Verdict | Key reason |
|---|---|---|
| v4 mechanism designer | Good, if composed | A short is "borrow the basket token, sell it on the STARR pool". The grade can price margin too (LTV, borrow rate): one grade, three jobs. |
| Security auditor | Bad to build now | Liquidations on feeds silent up to 73h. A paused leg can block buybacks. Wrapper-price exploits in tokenized-stock lending. The hook is already in the HIGH risk tier, so keep this out of the hook. |
| Hackathon judge (UHI11) | Bad before Dec 3 | A half-built short dilutes "one grade, two jobs". Perps-in-a-hook winners made perps the whole project. |
| Product (Robinhood/Hyperliquid lens) | Good | Two-sided markets, Hyperliquid's long/short language, and LPs and curators can hedge their exposure. |
| LP economist | Good, net | Shorts add round-trip volume that pays grade-priced fees, and lending basket tokens becomes a new yield. Informed short flow is partly priced by the grade. |
| Compliance | Caution | Stock Tokens are debt securities, not offered to US persons. Short or leveraged exposure raises the regulatory profile, so label it demo/research. |

**Resolution:**
- Ship Long now.
- Ship Short as a preview + Coming soon, wired through a port.
- Build the short **by composition**: a borrowable basket token plus STARR as the risk oracle and the swap venue. Never as a perp engine.

**Handoff.** In PR 0:
- Open a GitHub issue titled "Long/Short for baskets: protocol requirements", with the notes below, and link it from ADR-0009.
- If a protocol agent session is running (`ListAgents`), send it the issue link with `SendMessage`.

**Notes for the protocol agent:**
1. **The basket must be a token.** Merge `StarrBasketVault` (`feature/83-basket-vault`) first.
2. **Make it borrowable.**
   - Prefer an existing audited isolated-lending market, if one is deployed on chain 4663. Morpho/Euler availability there is unverified, so check it.
   - Fall back to a minimal fork-only market for the demo, clearly labelled.
   - Do not write a general lending protocol.
3. **Basket price oracle:**
   - NAV comes from the legs' Chainlink feeds, using STARR's freeze conditions: staleness 25h/73h, paused or `oraclePaused` legs, sampling lag.
   - While frozen, block opening shorts and new borrows; repay and close always work. This mirrors "LP exits never freeze".
4. **Risk-priced margin:**
   - max LTV and the borrow rate are pure functions of the grade, in one place.
   - Size the LTV buffers for the worst weekend gap (73h of feed silence).
5. **Liquidations:**
   - Never liquidate on a stale or frozen price.
   - Define the paused-leg case explicitly: a grace period, interest accrual, no forced liquidation while frozen.
6. **One-click router (zap):**
   - Open: deposit USDG → borrow the basket → sell it on the STARR pool (or redeem in kind and sell the legs).
   - Close: buy the basket back → repay → withdraw.
   - Every swap pays the grade-priced fee, which brings more volume to LPs.
7. **Keep it out of the hook.** Use separate contracts, with no new hook permissions.
8. **Tests:**
   - an invariant of "no bad debt" under a 73h gap and a paused-leg scenario
   - fork tests on the 106-day real-data replay
   - the OpenZeppelin base where applicable
   - an audit before any mainnet use
9. **Process:** write ADR-0010 "Short exposure via a borrowable basket token" before code. Use gitflow and issue-first, with PRs of at most 400 lines.
10. **Interface the frontend expects.** The frontend's `ShortMarketPort` maps 1:1 to these reads, writes and events:
    - `capability`
    - `quoteOpen(basket, collateral, size)` → `{ borrowRateApr, maxLtv, entryNav, liquidationNav, lpFee, managerFee }`
    - `open`
    - `close(positionId)`
    - `positions(account)` → `{ size, entryNav, borrowed, collateral, healthFactor, liquidationNav, accruedInterest }`
    - events: `PositionOpened` / `PositionClosed` / `PositionLiquidated`

    When these exist on the fork, only the adapter changes, and the UI flips from preview to live.

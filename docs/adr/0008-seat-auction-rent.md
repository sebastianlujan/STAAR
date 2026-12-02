# ADR-0008: Seat auction with adjusted risk rent

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

STARR's twist is that one verifiable risk grade prices both the LP fee ([ADR 0007](0007-hook-fee-policy.md)) and the rent floor for the pool's manager seat, the Adjusted Risk Rent (ARR). The seat is a market for LP fee rights: during a term the seat holder earns the pool's whole grade-priced fee, and LPs earn the rent instead (fixed for floating). A riskier basket pays LPs more rent. The earlier prototype sent rent to a configurable recipient and kept admin setters.

## Decision

- `StarrSeatAuction` runs an English auction for a fixed term, ported from the earlier prototype's management auction and its tests. Refunds use the pull pattern, a late bid extends the auction (anti-sniping), and a sitting manager is never cut off before its term ends. [ADR 0010](0010-modular-singletons.md) makes it one contract keyed by basket: `bid(basket, amount)`, `settle(basket)`, `drip(basket)` and `manager(basket)`, with refunds, `claimFees`, durations and `minRent` global.
- The bid floor is `minRent[notch]`, with the notch from `IRiskReader.riskOf(basket)` read at each bid. `minRent` comes from the LVR study through `sim/out/params.json` (`auction.minRent`, [#139](https://github.com/sebastianlujan/STAAR/pull/139), [`sim/README.md`](../../sim/README.md)): 10 USDG per 1-day term for notches 0 to 3, rising to 150 USDG at notch 11. The deploy script falls back to the placeholder `10·(n+1)` USDG only when `params.json` lacks it. Bids revert while the basket is frozen.
- The winning rent sits in escrow. A permissionless `drip()` donates the rent accrued so far to in-range LPs through `PoolManager.donate`, called from the auction's own unlock callback. One `drip()` donates at most `(rent + carry) × min(time since the last drip, 1 hour) / term` (`_DRIP_WINDOW`), and the rest stays due, so a deposit placed just before a `drip()` shares at most one window; hourly drips still deliver the whole rent within the term. If no liquidity is in range, the rent stays in escrow and the next `drip()` retries.
- **Fee rights.** During a term the LP fee is zero and the manager earns the whole grade fee as ERC-6909 claims ([ADR 0007](0007-hook-fee-policy.md)); the rent is the LPs' fixed, risk-priced income, and `drip()` donates rent only. The manager sets no rate. `manager()` names the seat holder, or zero outside a term.
- **Unseated LPs earn the fee.** While no seat holder exists (no bid cleared `minRent[notch]`, or the term ended), LPs earn the grade fee directly as the LP fee. So a high notch that prices out every bidder still pays LPs exactly when risk is highest.
- **Claims are pulled through the seat.** The manager calls `PoolManager.setOperator(seat, true)` (or approves the seat for the claim's id), then `claimFees(currency, amount)`: the seat burns the claims and takes the tokens to the caller in one unlock. The burn's owner is always `msg.sender`, never a parameter, so the operator approval cannot be used to burn another account's claims.
- **Why the full fee.** With a 5 bps toll, covering the placeholder rent floor of 10·(n+1) USDG/day took 20,000 to 240,000 USDG/day of volume. With the full fee of 0.05%·(n+1), break-even is about 20,000 USDG/day at every grade, so the seat can clear at any notch. The calibrated floors keep it flat: `minRent = fee × 100,000 USD`, so break-even is 100,000 USDG/day at every notch.
- **No owner after deploy.** Auction and term durations are immutable; the demo uses a 15-minute auction and a 1-day term, stated in the README. Removed from the prototype: the `rentRecipient` setter, the market and oracle setters, and the auction→manager bypass.

## Options Considered

| Dimension | Protocol recipient | Lump-sum donate at settle | Drip donate (chosen) | Floor locked at open | Floor read at each bid (chosen) |
|---|---|---|---|---|---|
| Rent reaches | A recipient | Whoever is in range at settle | In-range LPs across the term | n/a | n/a |
| Admin surface | Recipient setter | None | None | None | None |
| Floor tracks grade | n/a | n/a | n/a | No | Yes |
| Gas | One transfer | One donate | One donate per `drip()` | One read per auction | One oracle read per bid |

- **Rent to a protocol recipient.** Pros: simplest flow, as in the prototype. Cons: LPs bear the basket risk but get none of the rent, and a recipient setter is an admin surface.
- **Lump-sum donate at settle.** Pros: one donate, no escrow. Cons: one JIT deposit placed just before settle captures the whole term's rent.
- **Drip donation.** Pros: rent reaches LPs in proportion to time in range, and anyone can call `drip()`. Cons: escrow and gas per drip; JIT capture shrinks to one 1-hour window but remains.
- **Floor locked when the auction opens.** Pros: bidders see a fixed floor; one oracle read. Cons: the floor goes stale if the grade moves mid-auction.
- **Floor read at each bid.** Pros: the floor tracks the grade. Cons: bids depend on oracle liveness.
- **5 bps toll for the seat, unseated toll escrowed for LPs (superseded).** Pros: LPs keep the grade fee during a term. Cons: the toll rarely covers the rent floor, so the seat rarely clears; the escrow and a manager-set rate add state.
- **The full fee stream for the seat (chosen).** Pros: the auction prices real fee rights, and break-even volume no longer rises with the notch. Cons: LPs earn no swap fee during a term and rely on the rent; the delta carries the full grade fee (HIGH tier, [ADR 0007](0007-hook-fee-policy.md)).

## Trade-off Analysis

Drip reduces JIT capture but does not eliminate it: a deposit placed just before a `drip()` still shares one window's rent, and each drip costs gas. The security review (#93, M-1) found it worse in practice: a JIT position around each hourly drip, or the seat holder moving the price into a range only it holds with its fee-free swaps, can take nearly all of each window. The fix, accruing rent inside the hook before every liquidity change and swap, is tracked in #209. Reading the floor at each bid makes bids depend on oracle liveness, which matches the fail-closed rule: a frozen basket stops bids as it stops swaps.

## Consequences

- Easier: one number to point at, "notch rises → LP fee and rent floor rise → rent lands in LP positions".
- Harder: liveness. With no keeper the basket freezes, so swaps and bids halt while LP exits still work; rent may sit in escrow while no liquidity is in range.
- Harder: during a term LPs earn only the rent, so a rent below the term's fees leaves them short of the unseated fee; competition among bidders is what lifts the rent toward expected fees.
- Revisit: `minRent` if pools drift far from the LVR model's 100,000 USD/day reference volume ([`sim/README.md`](../../sim/README.md)).

## Action Items

1. [x] Port the prototype auction tests, and test that the floor tracks the notch, that a late bid extends the auction and that refunds are pulled ([#59](https://github.com/sebastianlujan/STAAR/pull/59), [#60](https://github.com/sebastianlujan/STAAR/pull/60)).
2. [x] Test against a real PoolManager that `drip()` raises fee growth for in-range LPs and keeps rent in escrow with no liquidity in range, and that no admin function remains ([#60](https://github.com/sebastianlujan/STAAR/pull/60), [#62](https://github.com/sebastianlujan/STAAR/pull/62)).
3. [x] Test against a real PoolManager that with no seat holder LPs earn the grade fee and no claims are minted, that the seated manager earns it and withdraws it with `claimFees`, which reverts without the operator approval and never burns another account's claims, and that `drip()` donates rent only ([#82](https://github.com/sebastianlujan/STAAR/issues/82)).
4. [ ] Run solidity-auditor and v4-security-foundations on the auction PR.
5. [x] Replace the placeholder `minRent` from `params.json` once the LVR study calibrates it ([#139](https://github.com/sebastianlujan/STAAR/pull/139)).

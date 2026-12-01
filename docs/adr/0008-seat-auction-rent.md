# ADR-0008: Seat auction with adjusted risk rent

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

STARR's twist is that one verifiable risk grade prices both the LP fee ([ADR 0007](0007-hook-fee-policy.md)) and the rent floor for the pool's manager seat, the Adjusted Risk Rent (ARR). The rent goes to LPs, so a riskier basket pays LPs more; the seat holder earns the capped manager fee. The earlier prototype sent rent to a configurable recipient and kept admin setters.

## Decision

- `StarrSeatAuction` runs an English auction for a fixed term, ported from the earlier prototype's management auction and its tests. Refunds use the pull pattern, a late bid extends the auction (anti-sniping), and a sitting manager is never cut off before its term ends.
- The bid floor is `minRent[notch]`, with the notch from `IRiskReader.riskOf(basket)` read at each bid. `minRent` comes from `params.json` (`auction.minRent`), falling back to placeholder defaults until the LVR study calibrates them. Bids revert while the basket is frozen.
- The winning rent sits in escrow. A permissionless `drip()` donates the rent accrued so far to in-range LPs through `PoolManager.donate`, called from the auction's own unlock callback. One `drip()` donates at most `(rent + carry) × min(time since the last drip, 1 hour) / term` (`_DRIP_WINDOW`), and the rest stays due, so a deposit placed just before a `drip()` shares at most one window; hourly drips still deliver the whole rent within the term. The escrowed fee claims go in full. If no liquidity is in range, the rent stays in escrow and the next `drip()` retries.
- **Unseated fee goes to LPs.** While no seat holder exists (no bid cleared `minRent[notch]`, or the term ended), the hook still charges the 5 bps cap and adds the claims to the escrow, so `drip()` donates them with the rent. Otherwise a high notch would raise the floor until nobody bids, and LPs would get no rent exactly when risk is highest.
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

## Trade-off Analysis

Drip reduces JIT capture but does not eliminate it: a deposit placed just before a `drip()` still shares one window's rent, and each drip costs gas. Reading the floor at each bid makes bids depend on oracle liveness, which matches the fail-closed rule: a frozen basket stops bids as it stops swaps.

## Consequences

- Easier: one number to point at, "notch rises → LP fee and rent floor rise → rent lands in LP positions".
- Harder: liveness. With no keeper the basket freezes, so swaps and bids halt while LP exits still work; rent may sit in escrow while no liquidity is in range.
- Harder: swappers pay the 5 bps cap even when no manager holds the seat; it is a risk premium paid to LPs, not to a manager.
- Revisit: calibrating `minRent` from the LVR study, and whether the manager-fee cap should scale by notch (that makes bids likelier; the unseated fee already keeps LPs paid).

## Action Items

1. [x] Port the prototype auction tests, and test that the floor tracks the notch, that a late bid extends the auction and that refunds are pulled ([#59](https://github.com/sebastianlujan/STAAR/pull/59), [#60](https://github.com/sebastianlujan/STAAR/pull/60)).
2. [x] Test against a real PoolManager that `drip()` raises fee growth for in-range LPs and keeps rent in escrow with no liquidity in range, and that no admin function remains ([#60](https://github.com/sebastianlujan/STAAR/pull/60), [#62](https://github.com/sebastianlujan/STAAR/pull/62)).
3. [x] Test against a real PoolManager that, with no seat holder, a swap pays the cap and `drip()` donates it to in-range LPs ([#63](https://github.com/sebastianlujan/STAAR/pull/63)).
4. [ ] Run solidity-auditor and v4-security-foundations on the auction PR.

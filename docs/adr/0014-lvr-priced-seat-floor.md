# ADR-0014: LVR-priced seat floor

**Status:** Accepted · **Date:** 2026-12-02 · **Deciders:** project maintainer

## Context

The seat bid floor is `minRent[notch]` ([ADR 0008](0008-seat-auction-rent.md)): a static table per notch, calibrated off-chain by the LVR study ([#139](https://github.com/sebastianlujan/STAAR/pull/139), [`sim/README.md`](../../sim/README.md)) against a 100,000 USD/day reference pool. A real pool's loss-versus-rebalancing (LVR) grows with its liquidity and its basket's volatility, so a deep or volatile pool can lose more to arbitrage in one term than the table's floor pays its LPs. The oracle already computes the basket's annualized volatility (`basketSigma`) and the PoolManager holds the pool's price and in-range liquidity, so the auction can price the pool's actual LVR on-chain.

## Decision

- **Floor.** `floor = max(minRent(notch), lvrRent)`. Later bids in the same auction must also beat the high bid by 5%, as before.
- **LVR rent.** `lvrRent = σ² · L · √P / 4 · TERM_DURATION / 365 days`: the closed-form LVR rate of in-range concentrated liquidity, `σ²/4` times the virtual currency1 reserve `L · √P` per year (Milionis, Moallemi, Roughgarden and Zhang, "Automated Market Making and Loss-Versus-Rebalancing", 2022, [arXiv:2208.06046](https://arxiv.org/abs/2208.06046)).
- **Inputs.** `σ` is `IRiskReader.basketSigma(basket)`, the annualized basket volatility in WAD. `L` is `StateLibrary.getLiquidity`, the pool's in-range liquidity. `√P` is the `sqrtPriceX96` that `bid` already reads from `getSlot0`, over 2^96. `basketSigma` moved from `IRiskGrader` into `IRiskReader`, since the auction holds only an `IRiskReader`. Moving it avoids declaring it in two bases, which would force an `override` on the oracle. The oracle's bytecode does not change.
- **Units.** `P` is currency1 per currency0 in raw units. Every basket pool holds the basket as currency0 and USDG as currency1: the factory only creates baskets that sort below USDG, and the PoolManager only initializes sorted keys, so a bid that finds the pool initialized has this order. `L · √P` is then in raw USDG units, so `lvrRent` is in USDG units, the same as `minRent` and the bid.
- **Arithmetic and rounding.** `reserve1 = fullMulDivUp(L, sqrtPriceX96, 2^96)`, then `lvrRent = fullMulDivUp(reserve1, σ·σ·TERM_DURATION, 4 · 365 days · 1e36)`, with solady's `FixedPointMathLib`. Both divisions round up, in favor of LPs, so the result is at least the exact value and above it by at most `1 + σ²·TERM_DURATION / (4 · 365 days)` wei, under 2 wei for a 1-day term and `σ` up to 400%. The 512-bit products cannot overflow for any `L` up to `uint128` and any `sqrtPriceX96` up to `uint160`. `σ·σ·TERM_DURATION` fits in 256 bits for any `σ` below 2^100 WAD.
- **Snapshot at the opening bid.** Only the bid that opens an auction computes `lvrRent`. It stores the value in `_openingLvrRent[basket]`, a new mapping placed after `_seats`, so every existing storage slot keeps its place. Later bids in that auction reuse the snapshot, so liquidity added after the opening bid cannot raise the floor under bidders who are already in. The next opening bid overwrites the snapshot. `minRent(notch)` is still read at every bid ([ADR 0008](0008-seat-auction-rent.md)).
- **View.** `lvrRent(basket)` returns the snapshot while an auction is open, and the live value otherwise: the LVR part of the floor the next bid faces. The `Auction` and `Term` structs, `auction()`, `term()` and every event are unchanged.
- **What stays static.** The `minRent` table, the constructor checks against `minRent[0]` (including the keeper-tip bound), the 5% increment, the durations, `settle`, `drip` and the hook.

## Options Considered

| Dimension | Static `minRent` only | Live LVR at each bid | LVR snapshot at opening (chosen) |
|---|---|---|---|
| Floor tracks the pool | No | Yes | Yes, at the opening bid |
| Liquidity added mid-auction moves the floor | n/a | Yes | No |
| Extra gas per bid | None | `basketSigma` and one liquidity read on every bid | On the opening bid only, plus one storage write |
| New storage | None | None | One word per basket |

- **Static `minRent` only.** Pros: cheapest, no oracle dependency beyond the notch. Cons: under-prices deep or volatile pools.
- **Live LVR at each bid.** Pros: always current. Cons: anyone can add liquidity during the auction to raise the floor above the high bid and grief the bidders; every bid pays for `basketSigma`.
- **LVR snapshot at the opening bid.** Pros: prices the pool as the auction opens, and the floor stays fixed for the rest of that auction. Cons: liquidity removed after the opening bid leaves the floor higher than the pool's LVR for that auction, and one more storage word.

## Trade-off Analysis

The opening bid now costs more gas: `basketSigma` reads every leg's moments, and the snapshot writes a new slot. In the gas snapshot the opening `bid` rises from 120,501 to 211,192 gas with a 3-leg basket. Later bids pay one warm read of the snapshot. `σ` from a leg with few samples is noisy: with no counted return, `basketSigma` reads 0 and the floor falls back to `minRent`. The grade already adds one notch for legs under 30 samples ([ADR 0001](0001-risk-model-single-index.md)). A frozen grade still reverts bids before `basketSigma` is read. If `basketSigma` reverts, for example on an unregistered leg, the bid reverts, which fails closed.

## Consequences

- Easier: the rent floor scales with the LPs' actual arbitrage loss, so a deep or volatile pool cannot be seated for less than its expected LVR.
- Known gap: the snapshot reads `L` and `√P` at one moment, chosen by the opening bidder. A bidder who first swaps the price out of the liquidity's range reads a low `L`, and the floor falls back to `minRent(notch)`, which is no worse than before this change. Someone who adds liquidity just before the opening bid raises the floor, at the cost of locking that capital in range.
- Harder: off-chain bidders (web app, keeper, scripts) must read `lvrRent(basket)` as well as `minRent(notch)`, or the opening bid may revert with `StarrSeatAuction_BidTooLow`.
- Revisit: the closed form assumes all liquidity is in range and the price follows geometric Brownian motion with no fees; it overstates LVR when fees deter arbitrage. Revisit if the hook's grade fee or #209's rent accrual changes what LPs lose.

## Action Items

1. [x] Test the closed form against exact values, the `max` against `minRent`, that the snapshot ignores liquidity added after the opening bid and that `lvrRent` is monotone in `σ` and `L`.
2. [ ] Show `max(minRent(notch), lvrRent(basket))` as the floor in the web app and the keeper.

# ADR-0007: Hook fee policy

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

The hookathon judges Uniswap v4 hooks, so STARR needs a hook that turns the oracle grade into pool behavior and pays the pool's fee to whoever holds its fee rights: LPs, or the seat holder during a term ([ADR 0008](0008-seat-auction-rent.md)). It must keep the swap path cheap, never block LP exits and leave no admin after deploy. In v4, `beforeSwap` can override the LP fee per swap only on a pool initialized with `DYNAMIC_FEE_FLAG`; on a static-fee pool the override is silently ignored.

## Decision

- `StarrHook` extends OpenZeppelin's audited Uniswap Hooks `BaseHook` (1.1.1, pinned by SHA; [ADR 0004](0004-contracts-tooling.md)) and enables `beforeInitialize`, `beforeAddLiquidity`, `beforeRemoveLiquidity`, `beforeSwap`, `afterSwap` and `afterSwapReturnDelta` (address flags `0x2AC4`). `beforeSwapReturnDelta` stays off, so there is no NoOp surface. `afterSwapReturnDelta` puts the hook in the HIGH risk tier.
- **Rent accrues before the liquidity in range changes** ([#209](https://github.com/sebastianlujan/STAAR/issues/209)). `beforeSwap`, `beforeAddLiquidity` and `beforeRemoveLiquidity` call the seat's hook-only `accrue(basket)`, which donates the rent accrued since the last payout to the liquidity in range inside the same unlock ([ADR 0008](0008-seat-auction-rent.md)). The call sits in try/catch: a paused or blocklisting quote, or any other failure, leaves the rent due and never blocks a swap or an LP. `beforeRemoveLiquidity` is HIGH risk in Uniswap's hook security guide because it can trap LP funds; here it reads no grade, has no revert path, and tests force the seat to fail, so LP exits still always work. Running the accrual out of gas cannot skip it on purpose, since the 1/64 of the gas it leaves cannot finish the rest of the operation.
- `beforeInitialize` requires currency0, currency1 and tickSpacing to match and `fee == DYNAMIC_FEE_FLAG`, else it reverts with `StarrHook_InvalidPoolKey()`. This binds the hook to one pool. [ADR 0010](0010-modular-singletons.md) replaces that binding: one hook serves every basket pool, admits only `poolKeyOf` a factory basket, and requires a start price within 1% of the basket's NAV (`StarrHook_InvalidPrice()`).
- `beforeSwap` reads `riskOf(basket)`. If the basket is frozen it reverts with `StarrHook_Frozen()`; otherwise it returns the LP fee `feeByNotch[min(notch, 11)]`, or 0 while a manager is seated, with `OVERRIDE_FEE_FLAG`. A never-poked basket reads `(11, true)`, so swaps halt until the first `poke`, and an oracle revert fails the swap.
- The 12 fees are packed as 20-bit values into one `uint256` immutable. The constructor requires each fee to be at most 999,998 pips (below a full swap fee, at which exact-output swaps revert) and non-decreasing in notch, else it reverts with `StarrHook_InvalidFees()`. The deployed fees come from the LVR study through `sim/out/params.json` ([#139](https://github.com/sebastianlujan/STAAR/pull/139), [`sim/README.md`](../../sim/README.md)): 100 pips (0.01%) for notches 0 to 3, rising to 1,500 pips (0.15%) at notch 11. They replace the placeholder `500 + 500·n` pips (0.05% to 0.60%).
- **The seat buys the full fee stream.** While `SEATS.manager(basket)` is set, the LP fee is 0 and `afterSwap` charges the whole grade fee, `abs(unspecified delta) × feeByNotch(notch) / 1e6`, through `afterSwapReturnDelta`, minted as ERC-6909 claims to the manager. Nobody sets a rate: the grade sets the fee. With no seat holder, LPs earn the grade fee directly as the LP fee and `afterSwap` returns 0. Both callbacks read the same seat and grade, which nothing can change inside one swap, so the hook stays stateless. The claims are pulled, so no token moves to the manager during a swap and a blocklisted manager cannot halt swaps; the manager withdraws them through the seat's `claimFees` after making the seat its PoolManager operator ([ADR 0008](0008-seat-auction-rent.md)). This replaces the earlier 5 bps manager toll and its manager-set rate ([#82](https://github.com/sebastianlujan/STAAR/issues/82)).
- **No owner after deploy.** The oracle, basket, pool key, fees, caps and the hook↔auction link are immutable, or set once in the deploy script and locked before `initialize`. No admin function remains, and tests assert that. Only the auction changes who holds the seat.
- **Delivery order.** The first hook PR ships only `beforeInitialize` + `beforeSwap`. A follow-up PR adds `afterSwap` + `afterSwapReturnDelta` for the seated fee.

## Options Considered

| Dimension | Custom curve / NoOp | Keeper `updateDynamicLPFee` | Static fee | `beforeSwap` override (chosen) | Fee-free manager swaps | 5 bps manager toll (superseded) | Grade fee to the seat via `afterSwapReturnDelta` (chosen) |
|---|---|---|---|---|---|---|---|
| Security risk | CRITICAL: hook owns swap deltas | Medium: keeper key | Lowest | Low: one view call, no deltas | Low: no deltas | HIGH: one 5 bps delta per swap | HIGH: one delta per swap, up to the full grade fee |
| Fee tracks grade | Per swap | Lags the keeper | Never | Per swap | n/a | No: constant cap | Per swap |
| Trust | Hook code | Keeper | None | Oracle | Swap `sender` | Seat holder, within the cap | Oracle |

- **Custom curve / NoOp.** Pros: full control of pricing. Cons: `beforeSwapReturnDelta` puts pool funds under hook accounting, the CRITICAL tier, far beyond what a fee needs.
- **Keeper calling `updateDynamicLPFee`.** Pros: no per-swap hook call. Cons: the fee lags the grade, a trusted live keeper is required, and swaps cannot be halted.
- **Static fee.** Pros: no hook logic. Cons: the grade has no effect on the pool, and a frozen basket keeps trading.
- **`beforeSwap` override.** Pros: the fee follows the grade on every swap; freezing halts swaps but never LP exits; no admin can change fees. Cons: changing fees means a new hook and pool; an oracle outage halts trading; the oracle's trust becomes the pool's trust.
- **Fee-free swaps for the manager (am-AMM style, no deltas).** Pros: no return-delta permission. Cons: the swap `sender` is usually a shared router, so a manager could make all router flow fee-free.
- **5 bps manager toll on top of the LP fee (superseded).** Pros: a small delta, and LPs keep the grade fee. Cons: under the placeholder schedule (rent floor 10·(n+1) USDG/day) a curator needed 20,000 to 240,000 USDG/day of volume just to cover the rent, so the seat rarely clears; the manager-set rate was a mutable value.
- **The whole grade fee to the seat via `afterSwapReturnDelta`.** Pros: the auction prices real fee rights; with the fee at 0.05%·(n+1), break-even is about 20,000 USDG/day at every grade; the seat earns from flow without trusting `sender`; pulled claims keep swaps live. Cons: HIGH risk tier with up to the full grade fee in the delta, two seat reads per swap, delta accounting that must be fuzzed, and LPs earn no swap fee during a term.
- **OpenZeppelin fee bases and `LiquidityPenaltyHook` (evaluated, deferred).** `BaseHookFee` (1.2 and later) is unaudited, mints the fee as claims to the hook instead of the seat holder, and adds a permissionless `handleHookFees` selector. `LiquidityPenaltyHook` hooks LP exits, and its window uses `block.number`, which on Robinhood Chain counts parent-chain blocks. Each conflicts with a decision above.

## Trade-off Analysis

One external view call per swap, estimated at 8–10k gas against a 50k target, buys a fresh LP fee and fail-closed halts. The rent accrual adds a seat call to every swap and liquidity change: `beforeSwap` measures 23.6k gas with nothing due (13.6k before), and an unseated swap 172k (162k). An add or removal that pays out rent costs about 52k more than one with nothing due. The first payout of a term costs more, since it writes fresh slots: that seated swap measures 263k against 168k before. Later swaps in the same block skip the accrual (a seated swap 154k against 151k). Immutable fees give up tuning without a redeploy in exchange for no admin key. The seated fee accepts the HIGH tier, and its delta now carries up to the full grade fee instead of 5 bps. Mitigations: the fee comes only from the immutable schedule, never from the manager; pulled ERC-6909 claims; fuzz tests in both directions, exact in and exact out; and sequence invariants that the hook holds nothing, a seated swap charges exactly the grade fee with LP fee 0, an unseated swap mints nothing, and claims held plus claimed equal fees charged. NoOp stays out of reach.

## Consequences

- Easier: a deterministic fee per notch that any trader can read, whoever earns it; no one can set the seated fee.
- Harder: fee changes require a new hook and pool; integrators see the frozen revert wrapped by PoolManager in `CustomRevert.WrappedError`; the HIGH tier needs more tests and review; the liquidity callbacks add gas to every add and removal, and the new permission bits gave the hook a new mined address.
- Revisit: the fee schedule if pools drift far from the LVR model's assumptions (daily volume of 10% of depth, [`sim/README.md`](../../sim/README.md)), and whether the seat should buy only a share of the fee. The seat auction is [ADR 0008](0008-seat-auction-rent.md).

## Action Items

1. [x] Test against a real PoolManager: dynamic-fee initialization, the override applied in a swap, the wrapped frozen revert, and rejection of static or foreign keys ([#31](https://github.com/sebastianlujan/STAAR/pull/31), [#63](https://github.com/sebastianlujan/STAAR/pull/63)).
2. [x] Test that a seated swap pays the manager exactly the grade fee with LP fee 0, and an unseated one pays LPs and mints no claims, in both directions, exact in and out, fuzzed and in the sequence invariants, and that no admin function remains ([#65](https://github.com/sebastianlujan/STAAR/pull/65), [#82](https://github.com/sebastianlujan/STAAR/issues/82)).
3. [x] Run a v4 security review on the hook; its stale-grade finding is fixed in [#65](https://github.com/sebastianlujan/STAAR/pull/65).
4. [x] Replace the placeholder fees from `params.json` once the LVR study calibrates them ([#139](https://github.com/sebastianlujan/STAAR/pull/139)).
5. [x] Accrue rent before every swap and liquidity change, with tests that a failing accrual never blocks a swap, an add or a removal ([#209](https://github.com/sebastianlujan/STAAR/issues/209)).

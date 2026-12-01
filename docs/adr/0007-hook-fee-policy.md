# ADR-0007: Hook fee policy

**Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** project maintainer

## Context

The hookathon judges Uniswap v4 hooks, so STARR needs a hook that turns the oracle grade into pool behavior and pays the holder of the pool's manager seat ([ADR 0008](0008-seat-auction-rent.md)). It must keep the swap path cheap, never block LP exits and leave no admin after deploy. In v4, `beforeSwap` can override the LP fee per swap only on a pool initialized with `DYNAMIC_FEE_FLAG`; on a static-fee pool the override is silently ignored.

## Decision

- `StarrHook` extends OpenZeppelin's audited Uniswap Hooks `BaseHook` (1.1.1, pinned by SHA; [ADR 0004](0004-contracts-tooling.md)) and enables `beforeInitialize`, `beforeSwap`, `afterSwap` and `afterSwapReturnDelta`. `beforeSwapReturnDelta` stays off, so there is no NoOp surface, and liquidity callbacks are not hooked, so LP exits can never be blocked. `afterSwapReturnDelta` puts the hook in the HIGH risk tier.
- `beforeInitialize` requires currency0, currency1 and tickSpacing to match and `fee == DYNAMIC_FEE_FLAG`, else it reverts with `StarrHook_InvalidPoolKey()`. This binds the hook to one pool.
- `beforeSwap` reads `riskOf(basket)`. If the basket is frozen it reverts with `StarrHook_Frozen()`; otherwise it returns `feeByNotch[min(notch, 11)] | OVERRIDE_FEE_FLAG`. A never-poked basket reads `(11, true)`, so swaps halt until the first `poke`, and an oracle revert fails the swap.
- The 12 fees are packed as 20-bit values into one `uint256` immutable. The constructor requires each fee to be at most 999,998 pips (below a full swap fee, at which exact-output swaps revert) and non-decreasing in notch, else it reverts with `StarrHook_InvalidFees()`. The placeholder defaults are `500 + 500·n` pips (0.05% to 0.60%) until the LVR study calibrates them through `params.json`.
- **Manager fee.** `afterSwap` takes a fee on the unspecified currency through `afterSwapReturnDelta` for the current seat holder. It is paid as ERC-6909 claims that the manager pulls, so no token moves to the manager during a swap and a blocklisted manager cannot halt swaps. The cap is a constant 5 bps (the earlier prototype allowed 1%). The manager sets its rate within [0, cap]. With no seat holder, the hook charges the cap and the claims go to the rent escrow, which `drip()` donates to in-range LPs ([ADR 0008](0008-seat-auction-rent.md)).
- **No owner after deploy.** The oracle, basket, pool key, fees, caps and the hook↔auction link are immutable, or set once in the deploy script and locked before `initialize`. No admin function remains, and tests assert that. The manager's rate is the only mutable value.
- **Delivery order.** The first hook PR ships only `beforeInitialize` + `beforeSwap`. A follow-up PR adds `afterSwap` + `afterSwapReturnDelta` for the manager fee.

## Options Considered

| Dimension | Custom curve / NoOp | Keeper `updateDynamicLPFee` | Static fee | `beforeSwap` override (chosen) | Fee-free manager swaps | Capped `afterSwapReturnDelta` fee (chosen) |
|---|---|---|---|---|---|---|
| Security risk | CRITICAL: hook owns swap deltas | Medium: keeper key | Lowest | Low: one view call, no deltas | Low: no deltas | HIGH: one capped delta per swap |
| Fee tracks grade | Per swap | Lags the keeper | Never | Per swap | n/a | n/a: constant cap |
| Trust | Hook code | Keeper | None | Oracle | Swap `sender` | Seat holder, within the cap |

- **Custom curve / NoOp.** Pros: full control of pricing. Cons: `beforeSwapReturnDelta` puts pool funds under hook accounting, the CRITICAL tier, far beyond what a fee needs.
- **Keeper calling `updateDynamicLPFee`.** Pros: no per-swap hook call. Cons: the fee lags the grade, a trusted live keeper is required, and swaps cannot be halted.
- **Static fee.** Pros: no hook logic. Cons: the grade has no effect on the pool, and a frozen basket keeps trading.
- **`beforeSwap` override.** Pros: the fee follows the grade on every swap; freezing halts swaps but never LP exits; no admin can change fees. Cons: changing fees means a new hook and pool; an oracle outage halts trading; the oracle's trust becomes the pool's trust.
- **Fee-free swaps for the manager (am-AMM style, no deltas).** Pros: no return-delta permission. Cons: the swap `sender` is usually a shared router, so a manager could make all router flow fee-free.
- **Manager fee via `afterSwapReturnDelta`, capped.** Pros: the seat earns from flow without trusting `sender`; a constant cap bounds every manager; pulled claims keep swaps live. Cons: HIGH risk tier, a second hook call per swap, and delta accounting that must be fuzzed.
- **OpenZeppelin fee bases and `LiquidityPenaltyHook` (evaluated, deferred).** `BaseHookFee` (1.2 and later) is unaudited, mints the fee as claims to the hook instead of the seat holder, and adds a permissionless `handleHookFees` selector. `LiquidityPenaltyHook` hooks LP exits, and its window uses `block.number`, which on Robinhood Chain counts parent-chain blocks. Each conflicts with a decision above.

## Trade-off Analysis

One external view call per swap, estimated at 8–10k gas against a 50k target, buys a fresh LP fee and fail-closed halts. Immutable fees give up tuning without a redeploy in exchange for no admin key. The manager fee accepts the HIGH tier in exchange for a constant 5 bps cap, pulled ERC-6909 claims, fuzz tests on the delta, and the v4-security-foundations plus solidity-auditor reviews; NoOp stays out of reach.

## Consequences

- Easier: a deterministic LP fee per notch that any trader can read, and a manager fee no one can raise above 5 bps.
- Harder: fee changes require a new hook and pool; integrators see the frozen revert wrapped by PoolManager in `CustomRevert.WrappedError`; the HIGH tier needs more tests and review.
- Revisit: the fee schedule once `sim/lvr.py` calibrates it, and whether the manager-fee cap should scale by notch (constant for now). The seat auction is [ADR 0008](0008-seat-auction-rent.md).

## Action Items

1. [x] Test against a real PoolManager: dynamic-fee initialization, the override applied in a swap, the wrapped frozen revert, and rejection of static or foreign keys ([#31](https://github.com/sebastianlujan/STAAR/pull/31), [#63](https://github.com/sebastianlujan/STAAR/pull/63)).
2. [x] Test that the manager fee stays at or under the cap (fuzzed), that with no manager the cap goes to the auction escrow, and that no admin function remains ([#63](https://github.com/sebastianlujan/STAAR/pull/63), [#65](https://github.com/sebastianlujan/STAAR/pull/65)).
3. [x] Run a v4 security review on the hook; its stale-grade finding is fixed in [#65](https://github.com/sebastianlujan/STAAR/pull/65).
4. [ ] Replace the placeholder fees from `params.json` once the LVR study calibrates them.

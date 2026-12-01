# ADR-0007: Hook fee policy

**Status:** Accepted · **Date:** 2026-11-30 · **Deciders:** project maintainer

## Context

The hookathon judges Uniswap v4 hooks, so STARR needs a minimal hook that turns the oracle grade into pool behavior. It must stay in a low audit-risk tier, keep the swap path cheap and never block LP exits. In v4, `beforeSwap` can override the LP fee per swap only on a pool initialized with `DYNAMIC_FEE_FLAG`; on a static-fee pool the override is silently ignored.

## Decision

- `StarrHook` extends `BaseHook` from v4-hooks-public and enables only `beforeInitialize` and `beforeSwap`, with every return-delta permission off. Liquidity callbacks are not hooked, so LP exits cannot be blocked.
- All configuration is immutable (PoolManager, oracle, basket, currency0, currency1, tickSpacing, fees), and the hook has no storage.
- `beforeInitialize` requires currency0, currency1 and tickSpacing to match and `fee == DYNAMIC_FEE_FLAG`, else it reverts with `StarrHook_InvalidPoolKey()`. This binds the hook to one pool.
- `beforeSwap` reads `riskOf(basket)`. If the basket is frozen it reverts with `StarrHook_Frozen()`; otherwise it returns `feeByNotch[min(notch, 11)] | OVERRIDE_FEE_FLAG`. A never-poked basket reads `(11, true)`, so swaps halt until the first `poke`, and an oracle revert fails the swap.
- The 12 fees are packed as 20-bit values into one `uint256` immutable. The constructor requires each fee to be at most `MAX_LP_FEE` and non-decreasing in notch, else it reverts with `StarrHook_InvalidFees()`.
- The placeholder defaults are `500 + 500·n` pips (0.05% to 0.60%) until the LVR study calibrates them through `params.json`.

## Options Considered

| Dimension | Custom curve / NoOp | Keeper `updateDynamicLPFee` | Static fee | `beforeSwap` override (chosen) |
|---|---|---|---|---|
| Security risk | CRITICAL: hook owns swap deltas | Medium: keeper key | Lowest | Low: one view call, no deltas |
| Fee tracks grade | Per swap | Lags the keeper | Never | Per swap |
| Halts when frozen | Possible | No | No | Yes, swaps only |
| Trust | Hook code | Keeper | None | Oracle |

- **Custom curve / NoOp.** Pros: full control of pricing. Cons: return-delta permissions put pool funds under hook accounting, which is the CRITICAL risk tier and far beyond what a fee needs.
- **Keeper calling `updateDynamicLPFee`.** Pros: no per-swap hook call. Cons: the fee lags the grade between transactions, a trusted live keeper is required, and swaps cannot be halted.
- **Static fee.** Pros: no hook logic. Cons: the grade has no effect on the pool, and a frozen basket keeps trading.
- **`beforeSwap` override.** Pros: the fee follows the grade on every swap; freezing halts swaps but never LP exits; no admin can change fees. Cons: changing fees means a new hook and pool; an oracle outage halts trading; the oracle's trust becomes the pool's trust.

## Trade-off Analysis

One external view call per swap, estimated at 8–10k gas against a 50k target, buys a fresh fee and fail-closed halts without any delta permission. Immutable fees give up tuning without a redeploy in exchange for no admin key and no fee storage.

## Consequences

- Easier: a small audit surface and a deterministic fee per notch that any trader can read.
- Harder: fee changes require a new hook and pool; integrators see the frozen revert wrapped by PoolManager in `CustomRevert.WrappedError`.
- Revisit: the fee schedule once `sim/lvr.py` calibrates it; the manager fee and the seat auction come in later work.

## Action Items

1. [ ] Test against a real PoolManager: dynamic-fee initialization, the override applied in a swap, the wrapped frozen revert, and rejection of static or foreign keys.
2. [ ] Run v4-security-foundations and the solidity-auditor on the hook PR, then replace the placeholder fees from `params.json`.

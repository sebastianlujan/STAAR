import { describe, expect, it } from 'vitest';
import { liquidityForAmounts, rangeAround } from './liquidity';
import { depositEstimate, positionAmounts, principalInQuote, splitDepositBudget, withdrawalPlan } from './liquidityDeposit';

const pool = { sqrtPriceX96: 1n << 96n, tick: 0, tickSpacing: 60 };
const bounds = rangeAround(0, 60, null);

describe('USDG liquidity amounts', () => {
  it('preserves the budget exactly, including odd minor units and tiny amounts', () => {
    expect(splitDepositBudget(1n)).toBeNull();
    expect(splitDepositBudget(501n)).toEqual({ purchase: 250n, liquidity: 251n });
    for (const amount of [2n, 3n, 500_000_001n, (1n << 100n) + 1n]) {
      const split = splitDepositBudget(amount)!;
      expect(split.purchase + split.liquidity).toBe(amount);
    }
  });

  it('values only principal from real liquidity/range math, without charging unused amounts', () => {
    const estimate = depositEstimate(pool, 500_000_000n, 240_000_000n)!;
    expect(estimate.amount0).toBeLessThanOrEqual(240_000_000n);
    expect(estimate.amount1).toBeLessThanOrEqual(250_000_000n);
    expect(estimate.cashUsed).toBeLessThanOrEqual(500_000_000n);
    expect(estimate.principal).toBe(estimate.amount0 + estimate.amount1);
    expect(estimate.tickLower).toBe(-887220);
    expect(estimate.tickUpper).toBe(887220);
  });

  it('uses only the correct currency outside a position range', () => {
    const position = { tickLower: -60, tickUpper: 60, liquidity: 10n ** 18n };
    expect(positionAmounts(1n, position)[1]).toBe(0n);
    expect(positionAmounts(1n << 160n, position)[0]).toBe(0n);
  });

  it('aggregates positions and selects proportional liquidity without exceeding the requested principal', () => {
    const liquidity = liquidityForAmounts(pool.sqrtPriceX96, bounds.tickLower, bounds.tickUpper, 50_000_000n, 50_000_000n);
    const positions = [2n, 1n].map((tokenId) => ({ tokenId, liquidity, ...bounds }));
    const total = positions.reduce((sum, position) => sum + principalInQuote(pool, position), 0n);
    const plan = withdrawalPlan(pool, positions, 150_000_000n)!;
    expect(plan.items.map((item) => item.tokenId)).toEqual([1n, 2n]);
    expect(plan.items[0]!.liquidity).toBe(liquidity);
    expect(plan.items[1]!.liquidity).toBeLessThan(liquidity);
    expect(plan.removed).toBeLessThanOrEqual(150_000_000n);
    expect(150_000_000n - plan.removed).toBeLessThan(4n);
    expect(withdrawalPlan(pool, positions, total + 1n)).toBeNull();
    expect(withdrawalPlan(pool, positions, total)!.items.every((item) => item.liquidity === liquidity)).toBe(true);
  });
});

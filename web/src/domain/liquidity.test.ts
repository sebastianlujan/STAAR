import { describe, expect, it } from 'vitest';
import { isInRange, liquidityForAmounts, sqrtRatioAtTick } from './liquidity';

const Q96 = 1n << 96n;

describe('sqrtRatioAtTick', () => {
  it('matches the Uniswap TickMath vectors', () => {
    expect(sqrtRatioAtTick(0)).toBe(Q96);
    expect(sqrtRatioAtTick(1)).toBe(79232123823359799118286999568n);
    expect(sqrtRatioAtTick(-1)).toBe(79224201403219477170569942574n);
    expect(sqrtRatioAtTick(-887272)).toBe(4295128739n);
    expect(sqrtRatioAtTick(887272)).toBe(1461446703485210103287273052203988822378723970342n);
  });
});

describe('liquidityForAmounts', () => {
  it('uses only token0 below the range and only token1 above it', () => {
    expect(liquidityForAmounts(sqrtRatioAtTick(-700), -600, 600, 1_000_000n, 0n)).toBeGreaterThan(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(-700), -600, 600, 0n, 1_000_000n)).toBe(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(700), -600, 600, 0n, 1_000_000n)).toBeGreaterThan(0n);
    expect(liquidityForAmounts(sqrtRatioAtTick(700), -600, 600, 1_000_000n, 0n)).toBe(0n);
  });

  it('takes the scarcer side when the price is inside the range', () => {
    const both = liquidityForAmounts(Q96, -600, 600, 1_000_000n, 1_000_000n);
    expect(liquidityForAmounts(Q96, -600, 600, 1_000_000n, 0n)).toBe(0n);
    expect(liquidityForAmounts(Q96, -600, 600, 10_000_000n, 1_000_000n)).toBe(both);
  });
});

describe('isInRange', () => {
  it('includes the lower tick and excludes the upper', () => {
    expect([isInRange(-600, -600, 600), isInRange(600, -600, 600), isInRange(0, -600, 600)]).toEqual([true, false, true]);
  });
});

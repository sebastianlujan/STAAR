import { describe, expect, it } from 'vitest';
import { withdrawalLiquidity } from './withdrawal';

describe('withdrawalLiquidity', () => {
  it('rounds a partial withdrawal down and withdraws all liquidity at 100%', () => {
    expect(withdrawalLiquidity(101n, 25)).toBe(25n);
    expect(withdrawalLiquidity(101n, 100)).toBe(101n);
  });
  it('rejects invalid percentages, empty positions and amounts that round to zero', () => {
    for (const percent of [-1, 0, 101, 1.5, NaN, Infinity]) expect(withdrawalLiquidity(100n, percent)).toBeNull();
    expect(withdrawalLiquidity(0n, 100)).toBeNull();
    expect(withdrawalLiquidity(1n, 25)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { aprBreakdown, blendedApr, inRangeValueEstimate, rentApr, swapFeeApr } from './earn';

const usdg = (n: number): bigint => BigInt(n) * 10n ** 6n;

describe('earn', () => {
  it('annualizes swap fees on tvl', () => {
    expect(swapFeeApr(usdg(100_000), 4_000, usdg(365_000))).toBeCloseTo(0.4, 10);
  });

  it('annualizes rent on tvl', () => {
    expect(rentApr(usdg(10), usdg(36_500))).toBeCloseTo(0.1, 10);
  });

  it('has no apr on an empty pool', () => {
    expect(swapFeeApr(usdg(1), 4_000, 0n)).toBeNull();
    expect(rentApr(usdg(1), 0n)).toBeNull();
  });

  it('blends by seated share and clamps it', () => {
    expect(blendedApr(0.2, 0.1, 0.5)).toBeCloseTo(0.15, 10);
    expect(blendedApr(0.2, 0.1, 2)).toBeCloseTo(0.1, 10);
    expect(blendedApr(0.2, 0.1, -1)).toBeCloseTo(0.2, 10);
  });

  it('has no blend when either regime is unknown', () => {
    expect(blendedApr(null, 0.1, 0.5)).toBeNull();
    expect(blendedApr(0.2, null, 0.5)).toBeNull();
  });

  it('values virtual reserves in currency1', () => {
    const q96 = 1n << 96n;
    expect(inRangeValueEstimate(1_000n, q96)).toBe(2_000n);
    expect(inRangeValueEstimate(0n, q96)).toBe(0n);
  });
});

describe('aprBreakdown', () => {
  it('pays swap fees only while unseated', () => {
    expect(aprBreakdown(false, 1500, 0n, 1_000_000n)).toEqual({ swap: 0.2737, rent: 0 });
  });

  it('pays rent only while seated', () => {
    expect(aprBreakdown(true, 1500, 10n, 1_000n)).toEqual({ swap: 0, rent: 3.65 });
  });

  it('is unknown for an empty pool', () => {
    expect(aprBreakdown(true, 1500, 10n, 0n).rent).toBeNull();
  });
});

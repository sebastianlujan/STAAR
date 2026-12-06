import { describe, expect, it } from 'vitest';
import { inRangeValueEstimate } from './earn';

describe('earn', () => {
  it('values virtual reserves in currency1', () => {
    const q96 = 1n << 96n;
    expect(inRangeValueEstimate(1_000n, q96)).toBe(2_000n);
    expect(inRangeValueEstimate(0n, q96)).toBe(0n);
  });
});

import { describe, expect, it } from 'vitest';
import { minOutOf, spotOutOf } from './pool';

const PRICE_4 = 2n ** 97n;

describe('spotOutOf', () => {
  it('prices token0 in token1 at the square of the sqrt price', () => {
    expect(spotOutOf(10n, PRICE_4, true)).toBe(40n);
    expect(spotOutOf(40n, PRICE_4, false)).toBe(10n);
  });

  it('has no spot price before the pool is initialized', () => {
    expect(spotOutOf(10n, 0n, true)).toBe(0n);
    expect(spotOutOf(10n, 0n, false)).toBe(0n);
  });
});

describe('minOutOf', () => {
  it('takes the slippage off the quote, rounding down', () => {
    expect(minOutOf(1_000_000n, 50)).toBe(995_000n);
    expect(minOutOf(999n, 100)).toBe(989n);
  });
});

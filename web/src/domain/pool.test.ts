import { describe, expect, it } from 'vitest';
import { spotOutOf } from './pool';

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

import { describe, expect, it } from 'vitest';
import { ALL_LEGS, anchorPrices, basketVolOf, marketVolFor, stepPrices, type Prices } from './market';
import { mulberry32 } from './prng';

const path = (seed: number, steps: number, open = true): Prices => {
  const rng = mulberry32(seed);
  let prices = anchorPrices;
  for (let i = 0; i < steps; i++) prices = stepPrices(prices, rng, 0.24, open);
  return prices;
};

describe('marketVolFor', () => {
  it('sets the market vol so the basket vol equals the scenario vol', () => {
    expect(basketVolOf(marketVolFor(0.24))).toBeCloseTo(0.24, 10);
    expect(basketVolOf(marketVolFor(0.65))).toBeCloseTo(0.65, 10);
  });

  it('clamps at zero below the idiosyncratic floor', () => {
    expect(marketVolFor(0.01)).toBe(0);
  });
});

describe('stepPrices', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(path(42, 200)).toEqual(path(42, 200));
    expect(path(43, 200)).not.toEqual(path(42, 200));
  });

  it('moves every leg while the market is open', () => {
    const moved = path(42, 10);
    expect(Object.keys(moved)).toEqual(ALL_LEGS.map((l) => l.symbol));
    expect(Object.keys(moved)).toHaveLength(20);
    expect(Object.entries(moved).every(([symbol, price]) => price !== anchorPrices[symbol])).toBe(true);
  });

  it('is a flat line while the market is closed', () => {
    expect(path(42, 200, false)).toEqual(anchorPrices);
  });
});

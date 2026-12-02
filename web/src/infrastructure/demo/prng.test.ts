import { describe, expect, it } from 'vitest';
import { mulberry32, normal } from './prng';

const draw = (seed: number, n: number) => {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => rng());
};

describe('mulberry32', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(draw(42, 50)).toEqual(draw(42, 50));
    expect(draw(43, 50)).not.toEqual(draw(42, 50));
  });

  it('stays in [0, 1)', () => {
    expect(draw(7, 1000).every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

describe('normal', () => {
  it('has mean near 0 and deviation near 1', () => {
    const rng = mulberry32(42);
    const values = Array.from({ length: 20_000 }, () => normal(rng));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(Math.abs(sd - 1)).toBeLessThan(0.05);
  });
});

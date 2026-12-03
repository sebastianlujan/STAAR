import { describe, expect, it } from 'vitest';
import { alignRounds, rangeChange, rebase, spreadOf } from './benchmark';
import { WAD } from './wad';

const round = (t: number, price: number) => ({ t, priceWad: BigInt(price) * WAD });

describe('benchmark', () => {
  it('reads the last round at or before each time and never interpolates', () => {
    const rounds = [round(10, 100), round(30, 120)];
    expect(alignRounds([10, 20, 29, 30, 40], rounds)).toEqual([100n * WAD, 100n * WAD, 100n * WAD, 120n * WAD, 120n * WAD]);
  });

  it('leaves a gap before the first round', () => {
    expect(alignRounds([5, 10, 15], [round(10, 100)])).toEqual([null, 100n * WAD, 100n * WAD]);
    expect(alignRounds([5, 10], [])).toEqual([null, null]);
  });

  it('rebases to 100 at the first priced point and keeps gaps', () => {
    expect(rebase([null, 200n * WAD, 250n * WAD, null, 180n * WAD])).toEqual([null, 100, 125, null, 90]);
    expect(rebase([null, null])).toEqual([null, null]);
  });

  it('measures the change over the range from the last priced point', () => {
    expect(rangeChange([100, 125, null])).toBe(25);
    expect(rangeChange([100, 92.5])).toBeCloseTo(-7.5);
    expect(rangeChange([null, null])).toBeNull();
  });

  it('measures the spread in points and has none without both sides', () => {
    expect(spreadOf(25, 10)).toBe(15);
    expect(spreadOf(-3, 2)).toBe(-5);
    expect(spreadOf(null, 2)).toBeNull();
    expect(spreadOf(4, null)).toBeNull();
  });
});

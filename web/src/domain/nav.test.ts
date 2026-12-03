import { describe, expect, it } from 'vitest';
import type { Address, LegRef } from './types';
import { changeOf, indexOf, mintAmounts, navOf, navSeries, priceImpactBps, priceToWad, redeemAmounts, vsNavBps, weightsOf } from './nav';
import { WAD } from './wad';

const wad = (n: number): bigint => BigInt(n) * WAD;
const leg = (price: number) => ({ units: WAD, priceWad: wad(price) });

describe('nav', () => {
  it('scales feed answers to WAD', () => {
    expect(priceToWad(50_000_000_000n, 8)).toBe(500n * WAD);
    expect(priceToWad(5n, 18)).toBe(5n);
    expect(priceToWad(5_000n, 20)).toBe(50n);
  });

  it('sums units x price into the reference basket NAV of 900', () => {
    expect(navOf([leg(500), leg(150), leg(250)])).toBe(wad(900));
  });

  it('divides once and rounds down', () => {
    expect(navOf([{ units: 1n, priceWad: 1n }, { units: 1n, priceWad: 1n }])).toBe(0n);
    expect(navOf([{ units: WAD / 3n, priceWad: 3n * WAD }])).toBe(WAD - 1n);
    expect(navOf([])).toBe(0n);
  });

  it('is deterministic for the same inputs', () => {
    const legs = [leg(500), leg(150), leg(250)];
    expect(navOf(legs)).toBe(navOf([...legs]));
  });
});

describe('navSeries', () => {
  const a = { units: WAD, rounds: [{ t: 10, priceWad: wad(500) }, { t: 30, priceWad: wad(510) }] };
  const b = { units: WAD, rounds: [{ t: 20, priceWad: wad(150) }] };

  it('skips times before every leg has a price and carries last prices forward', () => {
    expect(navSeries([a, b], 0, 40)).toEqual([
      { t: 20, navWad: wad(650) },
      { t: 30, navWad: wad(660) },
      { t: 40, navWad: wad(660) },
    ]);
  });

  it('starts the window with the carried price at from', () => {
    expect(navSeries([a, b], 25, 40)[0]).toEqual({ t: 25, navWad: wad(650) });
  });

  it('appends now even when no round landed in the window', () => {
    expect(navSeries([a, b], 35, 50)).toEqual([
      { t: 35, navWad: wad(660) },
      { t: 50, navWad: wad(660) },
    ]);
  });

  it('is empty before any leg has priced', () => {
    expect(navSeries([a, b], 0, 15)).toEqual([]);
  });
});

describe('indexOf and changeOf', () => {
  it('normalizes the base to 100 and floors', () => {
    expect(indexOf(wad(900), wad(900))).toBe(wad(100));
    expect(indexOf(wad(990), wad(900))).toBe(wad(110));
    expect(indexOf(1n, 3n)).toBe(33_333_333_333_333_333_333n);
  });

  it('returns null for a zero base', () => {
    expect(indexOf(wad(1), 0n)).toBeNull();
    expect(changeOf(wad(1), 0n)).toBeNull();
  });

  it('is the signed fraction in WAD', () => {
    expect(changeOf(wad(990), wad(900))).toBe(WAD / 10n);
    expect(changeOf(wad(810), wad(900))).toBe(-WAD / 10n);
  });
});

describe('in-kind amounts', () => {
  const legs: LegRef[] = [3n, 7n].map((units, i) => ({
    token: { address: `0x${String(i + 1)}` as Address, symbol: 'T', decimals: 18 },
    units,
  }));

  it('rounds mint up and redeem down', () => {
    expect(mintAmounts(legs, WAD / 2n)).toEqual([2n, 4n]);
    expect(redeemAmounts(legs, WAD / 2n)).toEqual([1n, 3n]);
  });

  it('is exact on whole shares and zero for zero shares', () => {
    expect(mintAmounts(legs, WAD)).toEqual(redeemAmounts(legs, WAD));
    expect(mintAmounts(legs, 0n)).toEqual([0n, 0n]);
  });
});

describe('priceImpactBps', () => {
  it('measures against the post-fee spot output', () => {
    expect(priceImpactBps(9_960n, 10_000n, 4_000)).toBe(0);
    expect(priceImpactBps(9_000n, 10_000n, 4_000)).toBe(963);
  });

  it('never goes negative and survives a zero spot', () => {
    expect(priceImpactBps(20_000n, 10_000n, 0)).toBe(0);
    expect(priceImpactBps(0n, 0n, 0)).toBe(0);
  });
});

describe('weightsOf', () => {
  it('weighs legs by units times price', () => {
    const legs = [500n, 150n, 250n].map((p) => ({ units: WAD, priceWad: p * WAD }));
    expect(weightsOf(legs).map((w) => Math.round(w * 1000))).toEqual([556, 167, 278]);
  });

  it('is all zero for an empty basket value', () => {
    expect(weightsOf([{ units: 0n, priceWad: WAD }])).toEqual([0]);
  });
});

describe('vsNavBps', () => {
  const nav = 100n * WAD;

  it('is a premium when the trade pays more per share than NAV', () => {
    expect(vsNavBps(1_004n * WAD, 10n * WAD, nav)).toBe(40);
  });

  it('is a discount when the trade pays less per share than NAV', () => {
    expect(vsNavBps(995n * WAD, 10n * WAD, nav)).toBe(-50);
  });

  it('is zero at NAV', () => {
    expect(vsNavBps(1_000n * WAD, 10n * WAD, nav)).toBe(0);
  });

  it('hides when NAV is unknown or zero, or no shares trade', () => {
    expect(vsNavBps(1_000n * WAD, 10n * WAD, null)).toBeNull();
    expect(vsNavBps(1_000n * WAD, 10n * WAD, 0n)).toBeNull();
    expect(vsNavBps(1_000n * WAD, 0n, nav)).toBeNull();
  });
});

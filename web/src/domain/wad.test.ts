import { describe, expect, it } from 'vitest';
import { WAD, divWad, mulDivUp, mulWad, toWad, wadToNumber } from './wad';

describe('wad', () => {
  it('multiplies and divides at 18 decimals, rounding down', () => {
    expect(mulWad(2n * WAD, WAD / 4n)).toBe(WAD / 2n);
    expect(divWad(WAD, 3n * WAD)).toBe(333333333333333333n);
    expect(mulWad(1n, 1n)).toBe(0n);
  });

  it('rounds up on request and keeps exact results exact', () => {
    expect(mulDivUp(1n, 1n, 3n)).toBe(1n);
    expect(mulDivUp(6n, 1n, 3n)).toBe(2n);
    expect(mulDivUp(0n, 5n, 3n)).toBe(0n);
  });
});

describe('toWad', () => {
  it('scales a number to 18 decimals at nanounit precision', () => {
    expect(toWad(1.5)).toBe(15n * 10n ** 17n);
    expect(toWad(0)).toBe(0n);
  });
});

describe('wadToNumber', () => {
  it('keeps six decimals and truncates the rest', () => {
    expect(wadToNumber(1237_670_000_000_000_000_000n)).toBe(1237.67);
    expect(wadToNumber(1_999_999_999_999n)).toBe(0.000001);
  });
});

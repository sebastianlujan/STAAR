import { describe, expect, it } from 'vitest';
import { WAD, divWad, mulDivUp, mulWad } from './wad';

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

import { describe, expect, it } from 'vitest';
import { WAD } from '../domain/wad';
import { formatFee, formatUsd } from './format';

describe('format', () => {
  it('formats NAV in dollars and missing NAV as n/a', () => {
    expect(formatUsd(1237_670_000_000_000_000_000n)).toBe('$1,237.67');
    expect(formatUsd(900n * WAD)).toBe('$900.00');
    expect(formatUsd(null)).toBe('n/a');
  });

  it('formats the grade fee from pips', () => {
    expect(formatFee(310)).toBe('0.031%');
    expect(formatFee(1004)).toBe('0.1004%');
  });
});

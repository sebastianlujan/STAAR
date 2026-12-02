import { describe, expect, it } from 'vitest';
import { WAD } from '../domain/wad';
import { directionOf, formatChange, formatClock, formatFee, formatRemaining, formatUsd } from './format';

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

  it('formats the change with a sign and its direction', () => {
    expect(formatChange(WAD / 8n)).toBe('+12.50%');
    expect(formatChange(-WAD / 100n)).toBe('-1.00%');
    expect(formatChange(null)).toBe('n/a');
    expect([directionOf(1n), directionOf(-1n), directionOf(0n), directionOf(null)]).toEqual(['up', 'down', 'flat', 'flat']);
  });

  it('formats a remaining time in days, then hours', () => {
    expect(formatRemaining(3 * 86_400)).toBe('3 days');
    expect(formatRemaining(86_400)).toBe('1 day');
    expect(formatRemaining(5_000)).toBe('2 h');
    expect(formatRemaining(10)).toBe('1 h');
  });
});

describe('formatClock', () => {
  it('counts down as hours, minutes and seconds and never goes negative', () => {
    expect(formatClock(86_399)).toBe('23:59:59');
    expect(formatClock(75)).toBe('00:01:15');
    expect(formatClock(-5)).toBe('00:00:00');
  });
});

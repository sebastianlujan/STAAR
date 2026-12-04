import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import {
  DEFAULT_HYSTERESIS_S,
  LETTERS,
  REACHABLE_NOTCHES,
  applyPoke,
  bandOf,
  gradeViewOf,
  letterOf,
  notchOf,
  pendingUpgradeOf,
  type StoredRisk,
} from './grade';
import type { Notch } from './types';
import { WAD } from './wad';

const pct = (n: number) => (BigInt(Math.round(n * 100)) * WAD) / 10000n;
const fresh: StoredRisk = { notch: null, frozen: false, pendingNotch: 0, pendingSince: 0, pokedAt: 0 };
const D = DEFAULT_HYSTERESIS_S;

describe('letters and bands', () => {
  it('runs from A+ to D- and matches the prototype', () => {
    expect([0, 1, 4, 7, 10, 11].map((n) => letterOf(n as Notch))).toEqual(['A+', 'A', 'B', 'C', 'D', 'D-']);
    LETTERS.forEach((_, n) => expect(letterOf(n as Notch)).toBe(model.letterOf(n)));
  });

  it('puts 24% in C and gives edges to the higher band', () => {
    expect(bandOf(pct(24))[0]).toBe('C');
    expect([11.99, 12, 19.99, 20, 29.99, 30].map((s) => bandOf(pct(s))[0])).toEqual(['A', 'B', 'B', 'C', 'C', 'D']);
    for (const s of [5, 12, 24, 30, 65]) expect(bandOf(pct(s))[0]).toEqual(model.bandOf(pct(s))[0]);
    expect(bandOf(pct(30))[1]).toBe('30% or above');
  });

  it('grades one notch worse with a thin leg and reaches only eight notches', () => {
    expect([notchOf(pct(24), false), notchOf(pct(24), true), notchOf(pct(65), true)]).toEqual([7, 8, 11]);
    const reached = new Set([5, 12, 24, 65].flatMap((s) => [notchOf(pct(s), false), notchOf(pct(s), true)]));
    expect([...reached].sort((a, b) => a - b)).toEqual([...REACHABLE_NOTCHES]);
  });
});

describe('poke', () => {
  const start = applyPoke(fresh, 7, false, 1000, D);

  it('stores the first grade at once', () => {
    expect(start).toMatchObject({ notch: 7, pokedAt: 1000, pendingSince: 0 });
  });

  it('downgrades at once, then waits five days to upgrade', () => {
    const worse = applyPoke(start, 10, false, 2000, D);
    expect(worse.notch).toBe(10);
    const pending = applyPoke(worse, 1, false, 3000, D);
    expect(pending).toMatchObject({ notch: 10, pendingNotch: 1, pendingSince: 3000 });
    expect(pendingUpgradeOf(pending, { seconds: D, known: true })).toEqual({ notch: 1, eligibleAt: 3000 + D, estimate: false });
    expect(applyPoke(pending, 1, false, 3000 + D - 1, D).notch).toBe(10);
    expect(applyPoke(pending, 1, false, 3000 + D, D).notch).toBe(1);
  });

  it('applies only the worst candidate since the upgrade began, and a downgrade clears it', () => {
    const pending = applyPoke(applyPoke(start, 11, false, 2000, D), 4, false, 3000, D);
    const worstOf = applyPoke(pending, 8, false, 4000, D);
    expect(worstOf.pendingNotch).toBe(8);
    expect(applyPoke(worstOf, 11, false, 5000, D)).toMatchObject({ notch: 11, pendingSince: 0 });
  });

  it('records the frozen flag and poke time on every poke', () => {
    expect(applyPoke(start, 7, true, 5000, D)).toMatchObject({ frozen: true, pokedAt: 5000 });
  });
});

describe('pending upgrade and grade view', () => {
  it('has no pending upgrade when idle and flags an unknown delay as an estimate', () => {
    expect(pendingUpgradeOf(applyPoke(fresh, 7, false, 1, D), { seconds: D, known: true })).toBeNull();
    const pending = applyPoke(applyPoke(fresh, 10, false, 1, D), 4, false, 2, D);
    expect(pendingUpgradeOf(pending, { seconds: D, known: false })?.estimate).toBe(true);
  });

  it('never shows a never-poked or unreadable basket as D-', () => {
    expect(gradeViewOf(null)).toEqual({ kind: 'ungraded' });
    expect(gradeViewOf(fresh)).toEqual({ kind: 'ungraded' });
    expect(gradeViewOf({ ...fresh, notch: 7 })).toEqual({ kind: 'graded', notch: 7, letter: 'C' });
  });
});

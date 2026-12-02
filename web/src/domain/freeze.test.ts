import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import { freezeOf, frozenConditions, isGradeStale, reasonText, swapsOpen, type FreezeLeg } from './freeze';
import type { StoredRisk } from './grade';

const H = 3600;
const THU = 20783;
const MON = 20787;
const TUE_NOON = (MON + 1) * 86400 + 12 * H;

const leg: FreezeLeg = { symbol: 'QQQ', feed: '0xfeed', samples: 40, paused: false, oraclePaused: false, updatedAt: TUE_NOON - H };
const healthy = { now: TUE_NOON, lastDay: MON, marketSamples: 40, legs: [leg] };
const codes = (patch: Partial<typeof healthy>, legPatch: Partial<FreezeLeg> = {}) =>
  frozenConditions({ ...healthy, ...patch, legs: [{ ...leg, ...legPatch }] }).map((c) => c.code);

describe('frozen conditions', () => {
  it('has none for a healthy basket, including a weekend-old feed on Monday', () => {
    expect(codes({})).toEqual([]);
    expect(codes({ now: MON * 86400 + 10 * H, lastDay: MON - 3 }, { updatedAt: (MON - 3) * 86400 + 21 * H })).toEqual([]);
  });

  it('returns each condition on its own and 74h is stale even on Monday', () => {
    expect(codes({ marketSamples: 0 })).toEqual(['market-unsampled']);
    expect(codes({ lastDay: THU })).toEqual(['sampling-lag']);
    expect(codes({}, { feed: null })).toEqual(['unregistered']);
    expect(codes({}, { samples: 0 })).toEqual(['leg-unsampled']);
    expect(codes({}, { paused: true })).toEqual(['paused']);
    expect(codes({}, { oraclePaused: true })).toEqual(['oracle-paused']);
    expect(codes({}, { paused: null })).toEqual(['token-unreadable']);
    expect(codes({}, { updatedAt: null })).toEqual(['feed-unreadable']);
    expect(codes({}, { updatedAt: TUE_NOON - 26 * H })).toEqual(['stale-feed']);
    expect(codes({ now: MON * 86400 + 10 * H, lastDay: MON - 3 }, { updatedAt: MON * 86400 - 64 * H })).toEqual(['stale-feed']);
  });

  it('matches the prototype and its reason copy', () => {
    const raw = { ...healthy, lastDay: THU, legs: [{ ...leg, paused: true }] };
    expect(frozenConditions(raw)).toEqual(model.frozenReasons(raw));
    expect(reasonText({ code: 'paused', leg: 'QQQ' })).toEqual(model.reasonText({ code: 'paused', leg: 'QQQ' }));
    expect(reasonText({ code: 'never-poked' })[0]).toBe('Not graded yet.');
  });
});

describe('grade staleness', () => {
  it('is stale only strictly past the longest feed age', () => {
    expect([isGradeStale(TUE_NOON - 25 * H, TUE_NOON), isGradeStale(TUE_NOON - 25 * H - 1, TUE_NOON)]).toEqual([false, true]);
  });
});

describe('freeze view', () => {
  const stored = (patch: Partial<StoredRisk>): StoredRisk => ({ notch: 10, frozen: false, pendingNotch: 0, pendingSince: 0, pokedAt: 0, ...patch });
  const some = [{ code: 'paused' as const, leg: 'QQQ' }];

  it('goes live, freezing, frozen, then cleared, and agrees with the prototype', () => {
    expect(freezeOf(false, stored({}), [])).toEqual({ state: 'live' });
    expect(freezeOf(false, stored({}), some).state).toBe('freezing');
    expect(freezeOf(true, stored({ frozen: true }), some).state).toBe('frozen');
    expect(freezeOf(true, stored({ frozen: true }), []).state).toBe('cleared');
    for (const [frozen, reasons] of [[true, []], [true, some], [false, some], [false, []]] as const) {
      expect(freezeOf(frozen, stored({ frozen }), reasons).state).toBe(model.stateOf(frozen, reasons));
    }
  });

  it('names why a cleared basket stays closed', () => {
    const cause = (s: StoredRisk | null) => freezeOf(true, s, []);
    expect(cause(null)).toEqual({ state: 'cleared', cause: 'unknown' });
    expect(cause(stored({ notch: null }))).toEqual({ state: 'cleared', cause: 'never-poked' });
    expect(cause(stored({ frozen: true }))).toEqual({ state: 'cleared', cause: 'resolved' });
    expect(cause(stored({}))).toEqual({ state: 'cleared', cause: 'stale-grade' });
  });

  it('keeps swaps closed once paused or cleared', () => {
    expect([{ state: 'live' as const }, freezeOf(false, null, some), freezeOf(true, null, some), freezeOf(true, null, [])].map(swapsOpen)).toEqual([true, true, false, false]);
  });
});

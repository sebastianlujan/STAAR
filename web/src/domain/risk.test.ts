import { describe, expect, it } from 'vitest';
// @ts-expect-error the prototype module ships no types
import * as model from '../../grade-card/model.mjs';
import { placeholderFeeSchedule } from './fee';
import type { StoredRisk } from './grade';
import { contributionsOf, riskCardOf, sharesOf, volOf, weightsOf, type RiskLeg, type RiskRaw } from './risk';
import { WAD } from './wad';

const e18 = (x: number) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;
const H = 3600;
const MON = 20787;
const TUE_NOON = (MON + 1) * 86400 + 12 * H;

const legs: RiskLeg[] = [
  { units: e18(1), lastPrice: e18(600), beta: e18(1.4), idio: e18(0.00004) },
  { units: e18(2), lastPrice: e18(180), beta: e18(2), idio: e18(0.0003) },
  { units: e18(0.5), lastPrice: e18(400), beta: e18(-0.5), idio: e18(0.0002) },
];
const VAR_M = e18(0.00026);

describe('risk', () => {
  it('weights capital by units times price, summing to 1, and survives a zero total', () => {
    const w = weightsOf(legs);
    expect(w).toEqual([(600n * WAD) / 1160n, (360n * WAD) / 1160n, (200n * WAD) / 1160n]);
    expect(weightsOf([{ units: e18(1), lastPrice: 0n }])).toEqual([0n]);
    expect(w).toEqual(model.weightsOf(legs));
  });

  it('splits risk across legs with a negative-beta hedge taking variance out', () => {
    const w = weightsOf(legs);
    const { betaB, c } = contributionsOf(w, legs, VAR_M);
    const shares = sharesOf(c);
    expect(Math.abs(shares.reduce<number>((a, s) => a + (s ?? 0), 0) - 1)).toBeLessThan(0.001);
    expect(shares[2]).toBeLessThan(0);
    expect(sharesOf([0n, 0n])).toEqual([null, null]);
    expect({ betaB, c }).toEqual(model.contributionsOf(w, legs, VAR_M));
  });

  it('annualizes a daily variance like the prototype', () => {
    expect(volOf(VAR_M)).toBe(model.volOf(VAR_M));
    expect(volOf(0n)).toBe(0);
  });
});

describe('risk card', () => {
  const stored = (patch: Partial<StoredRisk>): StoredRisk => ({ notch: 7, frozen: false, pendingNotch: 0, pendingSince: 0, pokedAt: TUE_NOON, ...patch });
  const raw = (patch: Partial<RiskRaw> = {}): RiskRaw => ({
    now: TUE_NOON,
    lastDay: MON,
    marketSamples: 40,
    legs: legs.map((l) => ({ ...l, symbol: 'QQQ', feed: '0xfeed', samples: 40, paused: false, oraclePaused: false, updatedAt: TUE_NOON - H })),
    marketVariance: VAR_M,
    stored: stored({}),
    onchainFrozen: false,
    fees: placeholderFeeSchedule,
    ...patch,
  });

  it('starts at C with a 0.40% fee and live swaps', () => {
    const card = riskCardOf(raw());
    expect(card.grade).toEqual({ kind: 'graded', notch: 7, letter: 'C' });
    expect([card.fee, card.freeze]).toEqual([4000, { state: 'live' }]);
    expect(card.legs.map((l) => l.weight)).toEqual(weightsOf(legs));
  });

  it('shows a never-poked basket as ungraded and cleared, never D-', () => {
    const card = riskCardOf(raw({ stored: stored({ notch: null }), onchainFrozen: true }));
    expect([card.grade.kind, card.fee, card.freeze]).toEqual(['ungraded', null, { state: 'cleared', cause: 'never-poked' }]);
  });

  it('agrees with the prototype card state', () => {
    const base = { ...raw(), risk: { notch: 10, frozen: true }, fees: [...Array(12).keys()].map((n) => 500 * (n + 1)) };
    const ours = (patch: Partial<RiskRaw>, frozen: boolean) =>
      riskCardOf(raw({ ...patch, stored: stored({ notch: 10, frozen }), onchainFrozen: frozen })).freeze.state;
    expect(model.cardOf(base).state).toBe(ours({}, true));
    expect(model.cardOf({ ...base, lastDay: 20783 }).state).toBe(ours({ lastDay: 20783 }, true));
    expect(model.cardOf({ ...base, lastDay: 20783, risk: { notch: 10, frozen: false } }).state).toBe(ours({ lastDay: 20783 }, false));
  });
});

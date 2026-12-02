import { describe, expect, it } from 'vitest';
import { feeBarsOf, feeReasonOf, legSharesOf } from './explain';
import { calibratedFeeSchedule } from './fee';
import { WAD } from './wad';

const e18 = (x: number) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;

describe('explain', () => {
  it('pairs each leg with its capital weight and risk share', () => {
    const legs = [
      { units: e18(1), lastPrice: e18(300), beta: e18(1), idio: e18(0.0001) },
      { units: e18(1), lastPrice: e18(100), beta: e18(2), idio: e18(0.0003) },
    ];
    const rows = legSharesOf(legs, e18(0.00026));
    expect(rows.map((r) => r.weight)).toEqual([0.75, 0.25]);
    expect(rows.reduce((s, r) => s + (r.share ?? 0), 0)).toBeCloseTo(1, 6);
  });

  it('marks the applied grade and the unreachable notches as planned', () => {
    const bars = feeBarsOf(calibratedFeeSchedule, { kind: 'graded', notch: 4, letter: 'B' });
    expect(bars.map((b) => b.letter)).toEqual(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-']);
    expect(bars.filter((b) => b.planned).map((b) => b.letter)).toEqual(['A+', 'B+', 'C+', 'D+']);
    expect(bars.find((b) => b.applied)).toMatchObject({ letter: 'B', pips: 127 });
    expect(feeBarsOf(calibratedFeeSchedule, { kind: 'ungraded' }).some((b) => b.applied)).toBe(false);
  });

  it('explains a grade with vol, beta and its band', () => {
    expect(feeReasonOf({ sigma: e18(0.18), beta: (WAD * 3n) / 2n })).toEqual({ vol: 0.18, beta: 1.5, band: 'B', range: '12% to 20%' });
    expect(feeReasonOf(null)).toBeNull();
  });
});

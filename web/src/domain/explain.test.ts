import { describe, expect, it } from 'vitest';
import { feeReasonOf, legSharesOf } from './explain';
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

  it('gives a leg with no volatility no risk share, and the rest all of it', () => {
    const legs = [
      { units: e18(1), lastPrice: e18(100), beta: e18(1), idio: e18(0.0002) },
      { units: e18(1), lastPrice: e18(100), beta: 0n, idio: 0n },
    ];
    const rows = legSharesOf(legs, e18(0.00026));
    expect(rows.map((r) => r.weight)).toEqual([0.5, 0.5]);
    expect(rows.map((r) => r.share)).toEqual([1, 0]);
  });

  it('gives a single leg all of the capital and all of the risk', () => {
    const rows = legSharesOf([{ units: e18(2), lastPrice: e18(50), beta: e18(1.2), idio: e18(0.0001) }], e18(0.00026));
    expect(rows.map((r) => [r.weight, r.share])).toEqual([[1, 1]]);
  });

  it('has no risk share to show when no leg moves', () => {
    const legs = [
      { units: e18(1), lastPrice: e18(100), beta: 0n, idio: 0n },
      { units: e18(1), lastPrice: e18(300), beta: 0n, idio: 0n },
    ];
    expect(legSharesOf(legs, e18(0.00026)).map((r) => r.share)).toEqual([null, null]);
  });

  it('explains a grade with vol, beta and its band', () => {
    expect(feeReasonOf({ sigma: e18(0.18), beta: (WAD * 3n) / 2n })).toEqual({ vol: 0.18, beta: 1.5, band: 'B', range: '12% to 20%' });
    expect(feeReasonOf(null)).toBeNull();
  });
});

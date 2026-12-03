import { describe, expect, it } from 'vitest';
import { calibratedFeeSchedule } from '../../../domain/fee';
import { healthOf, ladderOf } from '../../../domain/protocol';
import { ageText, healthPropsOf, rungsOf } from './protocolView';

const row = (storedFrozen: boolean) => ({
  address: '0x1' as const,
  symbol: 'TECH',
  health: healthOf({ now: 1_796_212_800, lastDay: 20_424, marketSamples: 0, legs: [] }, storedFrozen),
  ladder: ladderOf(calibratedFeeSchedule, 4),
});

describe('protocolView', () => {
  it('formats feed ages', () => {
    expect([ageText(null), ageText(1800), ageText(3 * 3600 + 12 * 60)]).toEqual(['no reading', '30 min', '3 h 12 min']);
  });

  it('turns freeze conditions into reasons and compares the stored flag to the live state', () => {
    const props = healthPropsOf(row(false));
    expect(props.reasons[0]?.what).toContain('no daily return');
    expect(props).toMatchObject({ stored: 'Open', live: 'would pause', synced: false });
  });

  it('marks the applied rung and the planned plus grades', () => {
    const rungs = rungsOf(row(false));
    expect(rungs.map((r) => r.state)).toEqual(['planned', 'open', 'open', 'planned', 'applied', 'open', 'planned', 'open', 'open', 'planned', 'open', 'open']);
    expect(rungs[11]?.height).toBe(100);
  });
});

import { describe, expect, it } from 'vitest';
import { healthOf } from '../../domain/protocol';
import { ageText, healthPropsOf } from './protocolView';

const row = (storedFrozen: boolean) => ({
  address: '0x1' as const,
  symbol: 'TECH',
  health: healthOf({ now: 1_796_212_800, lastDay: 20_424, marketSamples: 0, legs: [] }, storedFrozen),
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
});

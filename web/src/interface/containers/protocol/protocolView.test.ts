import { readFileSync } from 'node:fs';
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

  it('marks the applied rung and the unreachable plus grades', () => {
    const rungs = rungsOf(row(false));
    expect(rungs.map((r) => r.state)).toEqual(['unreachable', 'open', 'open', 'unreachable', 'applied', 'open', 'unreachable', 'open', 'open', 'unreachable', 'open', 'open']);
    expect(rungs[11]?.height).toBe(100);
  });

  it('shows each StarrHook.feeByNotch fee from the _fees that Deploy._loadParams reads from sim/out/params.json', () => {
    const params = JSON.parse(readFileSync(new URL('../../../../../sim/out/params.json', import.meta.url), 'utf8')) as { hook: { feeByNotch: number[] } };
    expect(calibratedFeeSchedule).toEqual(params.hook.feeByNotch);
    expect(rungsOf(row(false)).map((r) => r.fee)).toEqual(['0.01%', '0.01%', '0.01%', '0.01%', '0.0127%', '0.0173%', '0.0233%', '0.031%', '0.0398%', '0.0608%', '0.1004%', '0.15%']);
  });
});

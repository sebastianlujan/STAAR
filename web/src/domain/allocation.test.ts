import { describe, expect, it } from 'vitest';
import { allocationIsStale, pointWithinBudget, type AllocationReady } from './allocation';

describe('allocation selection and freshness', () => {
  it('selects the best solved return within budget without interpolation', () => {
    const frontier = [{ id: 'low', volatility: .1, expectedReturn: .04 }, { id: 'mid', volatility: .2, expectedReturn: .07 }, { id: 'high', volatility: .3, expectedReturn: .09 }];
    const snapshot = { frontier } as AllocationReady;
    expect(pointWithinBudget(snapshot, .25)?.id).toBe('mid');
    expect(pointWithinBudget(snapshot, .05)).toBeNull();
  });
  it('uses history time rather than collection time and respects weekend freshness', () => {
    const snapshot = { source: 'live', historyEnd: '2026-11-27', asOf: '2026-12-02T20:00:00Z' } as AllocationReady;
    expect(allocationIsStale(snapshot, Date.parse('2026-11-29T12:00:00Z'))).toBe(false);
    expect(allocationIsStale(snapshot, Date.parse('2026-12-02T20:00:00Z'))).toBe(true);
    expect(allocationIsStale({ ...snapshot, source: 'demo' }, Date.now())).toBe(false);
  });
});

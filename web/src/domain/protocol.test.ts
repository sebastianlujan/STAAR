import { describe, expect, it } from 'vitest';
import { calibratedFeeSchedule } from './fee';
import { healthOf, ladderOf } from './protocol';

const HOUR = 3600;
const WED_NOON = 1_796_212_800;
const leg = (symbol: string, updatedAt: number | null) => ({ symbol, feed: '0x1', samples: 40, paused: false, oraclePaused: false, updatedAt });

describe('healthOf', () => {
  const now = WED_NOON;
  const base = { now, lastDay: Math.floor(now / 86400), marketSamples: 40 };

  it('reports ages against the 25 h weekday max and a clean live state', () => {
    const health = healthOf({ ...base, legs: [leg('QQQ', now - 3 * HOUR)] }, false);
    expect(health.maxAgeS).toBe(25 * HOUR);
    expect(health.legs[0]).toMatchObject({ ageS: 3 * HOUR, stale: false });
    expect(health).toMatchObject({ liveFrozen: false, storedFrozen: false, lastSampled: 'Wednesday' });
  });

  it('flags a stale leg and a stored flag that lags the live state', () => {
    const health = healthOf({ ...base, legs: [leg('NVDA', now - 30 * HOUR)] }, false);
    expect(health.legs[0]?.stale).toBe(true);
    expect(health.conditions).toEqual([{ code: 'stale-feed', leg: 'NVDA' }]);
    expect(health.liveFrozen).toBe(true);
  });

  it('keeps a missing reading unstale but frozen', () => {
    const health = healthOf({ ...base, legs: [leg('TSLA', null)] }, true);
    expect(health.legs[0]).toMatchObject({ ageS: null, stale: false });
    expect(health.conditions[0]?.code).toBe('feed-unreadable');
  });
});

describe('ladderOf', () => {
  it('gives 12 rungs with the applied grade and the four planned plus grades unreachable', () => {
    const rungs = ladderOf(calibratedFeeSchedule, 4);
    expect(rungs).toHaveLength(12);
    expect(rungs.filter((r) => r.applied).map((r) => r.letter)).toEqual(['B']);
    expect(rungs.filter((r) => !r.reachable).map((r) => r.letter)).toEqual(['A+', 'B+', 'C+', 'D+']);
  });
});

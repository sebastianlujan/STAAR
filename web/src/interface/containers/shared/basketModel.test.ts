import { describe, expect, it } from 'vitest';
import frontierData from '../../../infrastructure/model/frontier-data.json';
import { assetStats, liveAssetHistory, MODEL, nearestMix, selectedPoint } from './basketModel';

describe('basket comparison model', () => {
  it('loads the 50 solved frontier points', () => {
    expect(MODEL.frontier).toHaveLength(50);
    expect(MODEL.symbols).toEqual(['TECH', 'MEGA', 'CHIPS', 'BALLAST', 'MOONSHOT']);
  });

  it('returns the stored weights for a selected mix, peer and exact comparison', () => {
    expect(selectedPoint({ kind: 'mix', index: 7 }, 'TECH').weights).toEqual(frontierData.frontier[7]!.weights);
    expect(selectedPoint({ kind: 'peer', symbol: 'MEGA' }, 'TECH').weights).toEqual(frontierData.peers[1]!.weights);
    expect(selectedPoint({ kind: 'match' }, 'TECH').weights).toEqual(frontierData.comparisons.TECH.weights);
    expect(selectedPoint({ kind: 'mix', index: 99 }, 'TECH')).toBe(MODEL.frontier[49]);
  });

  it('opens on the solved mix nearest the basket return', () => {
    const i = nearestMix('TECH');
    const gap = Math.abs(MODEL.frontier[i]!.expectedReturn - 0.095);
    expect(MODEL.frontier.every((p) => Math.abs(p.expectedReturn - 0.095) >= gap)).toBe(true);
  });

  it('derives asset change and volatility from the illustrative history, never liquidity', () => {
    const qqq = assetStats('QQQ');
    expect(qqq?.values).toHaveLength(22);
    expect(qqq?.volatility).toBeCloseTo(0.2055, 2);
    expect(qqq && 'liquidity' in qqq).toBe(false);
    expect(assetStats('NOPE')).toBeNull();
  });

  it('reads live leg prices and leaves volatility unavailable under 252 points', () => {
    const short = liveAssetHistory([{ time: 0, usd: 100 }, { time: 86_400, usd: 110 }]);
    expect(short).toMatchObject({ value: 110, volatility: null, dates: ['1970-01-01', '1970-01-02'] });
    expect(short?.change).toBeCloseTo(10);
    const daily = Array.from({ length: 253 }, (_, i) => ({ time: i * 86_400, usd: i % 2 ? 101 : 100 }));
    expect(liveAssetHistory(daily)?.volatility).toBeGreaterThan(0);
    expect(liveAssetHistory([])).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { createFakeMarketData } from '../testing/fakes';
import type { ChartView } from './getBasketHistory';
import { getBenchmark } from './getBenchmark';

const point = (t: number) => ({ t, navWad: WAD, changeWad: 0n, usd: 1, index: 100 });
const view: ChartView = { range: '1W', points: [point(10), point(20), point(30), point(40)], step: true, truncated: false };

describe('getBenchmark', () => {
  it('puts SPY on the NAV times, rebased to 100, with a gap before its first round', async () => {
    const marketData = createFakeMarketData();
    marketData.marketHistory = async () => [
      { t: 15, priceWad: 500n * WAD },
      { t: 30, priceWad: 550n * WAD },
    ];
    const points = await getBenchmark({ marketData }, view, new AbortController().signal);
    expect(points).toEqual([
      { time: 10, value: null },
      { time: 20, value: 100 },
      { time: 30, value: 110 },
      { time: 40, value: 110 },
    ]);
  });
});

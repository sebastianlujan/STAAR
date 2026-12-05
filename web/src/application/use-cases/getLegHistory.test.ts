import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { createFakeMarketData } from '../testing/fakes';
import { getLegHistory } from './getLegHistory';

describe('getLegHistory', () => {
  it('rebases every leg to 100 at its first point and keeps its USD price', async () => {
    const marketData = createFakeMarketData();
    marketData.legHistory = async () => [
      { symbol: 'AAA', points: [{ t: 1, priceWad: 50n * WAD }, { t: 2, priceWad: 60n * WAD }] },
      { symbol: 'BBB', points: [{ t: 1, priceWad: 200n * WAD }, { t: 2, priceWad: 150n * WAD }] },
    ];
    const lines = await getLegHistory({ marketData }, '0x1', '1D', new AbortController().signal);
    expect(lines).toEqual([
      { symbol: 'AAA', points: [{ time: 1, value: 100, usd: 50 }, { time: 2, value: 120, usd: 60 }] },
      { symbol: 'BBB', points: [{ time: 1, value: 100, usd: 200 }, { time: 2, value: 75, usd: 150 }] },
    ]);
  });
});

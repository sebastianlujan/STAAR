import { describe, expect, it } from 'vitest';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import type { MarketRow } from '../../../application/use-cases/listMarkets';
import { kpiTilesOf } from './kpiStrip';

const basket = (feePips: number) => ({ kind: 'basket', feePips }) as MarketRow;
const pool = (tvl: bigint, rent: bigint | null) => ({ tvl, quoteDecimals: 6, rent: rent === null ? null : { perDay: rent, termEnd: 0 } }) as EarnRow;

describe('kpiTilesOf', () => {
  it('sums liquidity and rent across pools and spans the fee range', () => {
    const tiles = kpiTilesOf([basket(300), basket(3_000), { kind: 'unreadable', address: '0x01', symbol: 'GONE' }], [pool(1_500_000_000n, 10_000_000n), pool(500_000_000n, null)]);
    expect(tiles.map((tile) => tile.value)).toEqual(['3', '≈ $2,000.00', '0.03% to 0.3%', '$10.00', 'Planned']);
    expect(tiles[3]?.hint).toBe('1 of 2 seats held');
  });

  it('shows no figures it cannot read', () => {
    expect(kpiTilesOf([], []).map((tile) => tile.value)).toEqual(['0', '≈ $0.00', 'n/a', '$0.00', 'Planned']);
  });
});

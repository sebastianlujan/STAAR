import { describe, expect, it } from 'vitest';
import type { EarnRow } from '../../application/use-cases/listEarn';
import type { MarketRow } from '../../application/use-cases/listMarkets';
import { kpiTilesOf } from './kpiStrip';

const basket = (symbol: string, feePips: number) => ({ kind: 'basket', symbol, feePips }) as MarketRow;
const pool = (tvl: bigint, rent: bigint | null) => ({ tvl, quoteDecimals: 6, rent: rent === null ? null : { perDay: rent, termEnd: 0 } }) as EarnRow;

describe('kpiTilesOf', () => {
  it('sums liquidity and rent across pools and spans the fee range', () => {
    const tiles = kpiTilesOf(
      [basket('TECH', 300), basket('MEGA', 3_000), { kind: 'unreadable', address: '0x01', symbol: 'GONE' }],
      [pool(2_513_888_640_000n, 10_000_000n), pool(500_000_000n, null)],
    );
    expect(tiles.map((tile) => tile.value)).toEqual(['3', '$2.51M', '0.03% – 0.3%', '$10/day']);
    expect(tiles.map((tile) => tile.hint)).toEqual(['TECH, MEGA, GONE', 'Estimated, all pools', 'Set by each risk grade', '1 of 2 seats held']);
  });

  it('names at most three baskets', () => {
    const tiles = kpiTilesOf(['A', 'B', 'C', 'D', 'E'].map((s) => basket(s, 300)), []);
    expect(tiles[0]?.hint).toBe('A, B, C +2');
  });

  it('shows no figures it cannot read and no placeholder tile', () => {
    const tiles = kpiTilesOf([], []);
    expect(tiles.map((tile) => tile.value)).toEqual(['0', '$0', 'n/a', '$0/day']);
    expect(tiles.map((tile) => tile.label)).not.toContain('Volume and fees paid');
  });
});

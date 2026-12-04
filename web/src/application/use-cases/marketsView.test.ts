import { describe, expect, it } from 'vitest';
import { WAD } from '../../domain/wad';
import { DEFAULT_QUERY, arrangeMarkets } from './marketsView';
import type { MarketRow } from './listMarkets';

const basket = (symbol: string, nav: bigint, feePips: number, letter: 'A' | 'B-' | 'C'): MarketRow => ({
  kind: 'basket',
  address: `0x${symbol.padStart(40, '0')}`,
  symbol,
  legs: [{ symbol: `${symbol}-LEG`, weight: 1 }],
  navWad: nav * WAD,
  grade: { kind: 'graded', notch: 1, letter },
  feePips,
  feeTo: 'lps',
  freeze: { state: 'live' },
});
const rows: MarketRow[] = [
  basket('TECH', 900n, 310, 'C'),
  basket('ALFA', 1200n, 100, 'A'),
  basket('BETA', 40n, 233, 'B-'),
  { kind: 'unreadable', address: '0x01', symbol: 'GONE' },
];
const symbols = (query: Partial<typeof DEFAULT_QUERY>) => arrangeMarkets(rows, { ...DEFAULT_QUERY, ...query }).map((r) => r.symbol);

describe('arrangeMarkets', () => {
  it('restores the LLD market order independently of discovery order and keeps categories distinct from grades', () => {
    const shuffled = ['MOONSHOT', 'BALLAST', 'CHIPS', 'TECH', 'MEGA'].map((symbol) => basket(symbol, 100n, 310, 'C'));
    expect(arrangeMarkets(shuffled, DEFAULT_QUERY).map((row) => row.symbol)).toEqual(['TECH', 'MEGA', 'CHIPS', 'BALLAST', 'MOONSHOT']);
    expect(arrangeMarkets(shuffled, { ...DEFAULT_QUERY, category: 'Diversifiers' }).map((row) => row.symbol)).toEqual(['BALLAST']);
    expect(arrangeMarkets(shuffled, { ...DEFAULT_QUERY, category: 'Technology' }).map((row) => row.symbol)).toEqual(['TECH', 'MEGA', 'CHIPS', 'MOONSHOT']);
  });
  it('keeps the curated reference order before unknown and unreadable markets', () => {
    expect(symbols({})).toEqual(['TECH', 'ALFA', 'BETA', 'GONE']);
  });

  it('sorts by nav and by fee in both directions', () => {
    expect(symbols({ sort: 'nav', dir: 'desc' }).slice(0, 3)).toEqual(['ALFA', 'TECH', 'BETA']);
    expect(symbols({ sort: 'fee', dir: 'asc' }).slice(0, 3)).toEqual(['ALFA', 'BETA', 'TECH']);
  });

  it('filters by grade band and drops rows without a grade', () => {
    expect(symbols({ band: 'B' })).toEqual(['BETA']);
    expect(symbols({ band: 'C' })).toEqual(['TECH']);
  });

  it('filters by name or leg symbol, case-insensitively', () => {
    expect(symbols({ text: 'alfa-l' })).toEqual(['ALFA']);
    expect(symbols({ text: 'gone' })).toEqual(['GONE']);
    expect(symbols({ text: 'tech' })).toEqual(['TECH']);
    expect(symbols({ text: 'nothing' })).toEqual([]);
  });
});

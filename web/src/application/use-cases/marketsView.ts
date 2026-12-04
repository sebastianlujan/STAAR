import { basketInfoOf, marketOrder, type MarketCategory } from '../../domain/basketInfo';
import type { MarketRow } from './listMarkets';

export type SortKey = 'reference' | 'symbol' | 'nav' | 'fee';
export type SortDir = 'asc' | 'desc';
export type BandFilter = 'all' | 'A' | 'B' | 'C' | 'D';
export type { MarketCategory } from '../../domain/basketInfo';
export type MarketsQuery = { sort: SortKey; dir: SortDir; band: BandFilter; text: string; category?: MarketCategory };

export const DEFAULT_QUERY: MarketsQuery = { sort: 'reference', dir: 'asc', band: 'all', text: '', category: 'All' };

const keyOf = (row: Extract<MarketRow, { kind: 'basket' }>, sort: SortKey): string | number =>
  sort === 'reference' ? marketOrder(row.symbol) : sort === 'symbol' ? row.symbol : sort === 'nav' ? Number(row.navWad ?? -1n) : row.feePips;

const compare = (a: string | number, b: string | number): number => (typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : Number(a) - Number(b));

function matches(row: MarketRow, { band, text, category = 'All' }: MarketsQuery): boolean {
  if (category !== 'All' && basketInfoOf(row.symbol)?.category !== category) return false;
  const needle = text.trim().toLowerCase();
  const names = [row.symbol, basketInfoOf(row.symbol)?.name ?? '', ...(row.kind === 'basket' ? row.legs.map((leg) => leg.symbol) : [])];
  if (needle && !names.some((name) => name.toLowerCase().includes(needle))) return false;
  if (band === 'all') return true;
  return row.kind === 'basket' && row.grade.kind === 'graded' && row.grade.letter.startsWith(band);
}

export function arrangeMarkets(rows: readonly MarketRow[], query: MarketsQuery): MarketRow[] {
  const kept = rows.filter((row) => matches(row, query));
  const baskets = kept.filter((row): row is Extract<MarketRow, { kind: 'basket' }> => row.kind === 'basket');
  const sign = query.dir === 'asc' ? 1 : -1;
  const sorted = baskets.toSorted((a, b) => sign * compare(keyOf(a, query.sort), keyOf(b, query.sort)));
  return [...sorted, ...kept.filter((row) => row.kind !== 'basket')];
}

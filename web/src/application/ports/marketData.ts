import type { Address, BasketRef, Seconds, Wad } from '../../domain/types';
import type { Capable, Watch } from './capability';

export type HistoryRange = '1D' | '1W' | '1M' | '3M' | '1Y' | 'ALL';
export const RANGE_SECONDS: Record<HistoryRange, Seconds> = { '1D': 86_400, '1W': 604_800, '1M': 2_592_000, '3M': 7_776_000, '1Y': 31_536_000, ALL: 63_072_000 };
export type LegPrice = { symbol: string; priceWad: Wad | null; updatedAt: Seconds | null };
export type NavSnapshot = {
  basket: Address;
  block: bigint | null;
  now: Seconds;
  navWad: Wad | null;
  legs: readonly LegPrice[];
  marketOpen: boolean;
};
export type History = {
  points: readonly { t: Seconds; navWad: Wad }[];
  startsAt: Seconds;
  truncated: boolean;
  step: boolean;
};

export type LegSeries = { symbol: string; points: readonly { t: Seconds; priceWad: Wad }[] };
export type HistoryOptions = { signal?: AbortSignal; onProgress?: (partial: History) => void };

export type MarketFeature = 'liveNav' | 'history' | 'shelf' | 'benchmark';
export interface MarketDataPort extends Capable<MarketFeature> {
  listBaskets(): Promise<readonly BasketRef[]>;
  readNav(basket: Address): Promise<NavSnapshot>;
  watchNav(basket: Address): Watch<NavSnapshot>;
  history(basket: Address, range: HistoryRange, options?: HistoryOptions): Promise<History>;
  legHistory(basket: Address, range: HistoryRange, options?: Pick<HistoryOptions, 'signal'>): Promise<readonly LegSeries[]>;
  // the oracle's market factor feed (SPY), oldest round first
  marketHistory(range: HistoryRange, options?: Pick<HistoryOptions, 'signal'>): Promise<LegSeries['points']>;
}

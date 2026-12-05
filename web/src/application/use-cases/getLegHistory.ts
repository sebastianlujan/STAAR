import { rebased } from '../../domain/nav';
import type { Address } from '../../domain/types';
import { wadToNumber } from '../../domain/wad';
import type { HistoryRange } from '../ports/marketData';
import type { Ports } from '../ports/ports';

export type LegLine = { symbol: string; points: readonly { time: number; value: number; usd: number }[] };

export async function getLegHistory({ marketData }: Pick<Ports, 'marketData'>, basket: Address, range: HistoryRange, signal: AbortSignal): Promise<LegLine[]> {
  const legs = await marketData.legHistory(basket, range, { signal });
  return legs.map(({ symbol, points }) => {
    const values = rebased(points.map((p) => p.priceWad));
    return { symbol, points: points.map((p, i) => ({ time: p.t, value: values[i] ?? 0, usd: wadToNumber(p.priceWad) })) };
  });
}

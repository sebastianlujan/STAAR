import { alignRounds, rebase } from '../../domain/benchmark';
import type { Ports } from '../ports/ports';
import type { ChartView } from './getBasketHistory';

export type BenchmarkPoint = { time: number; value: number | null };

// SPY on the NAV's own times, rebased to 100 like the NAV index; null where the feed has no round yet
export async function getBenchmark({ marketData }: Pick<Ports, 'marketData'>, view: ChartView, signal: AbortSignal): Promise<BenchmarkPoint[]> {
  const rounds = await marketData.marketHistory(view.range, { signal });
  const times = view.points.map((p) => p.t);
  const values = rebase(alignRounds(times, rounds));
  return times.map((time, i) => ({ time, value: values[i] ?? null }));
}

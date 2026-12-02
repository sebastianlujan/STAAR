import { changeOf, indexOf } from '../../domain/nav';
import type { Address, Seconds, Wad } from '../../domain/types';
import { wadToNumber } from '../../domain/wad';
import type { HistoryRange } from '../ports/marketData';
import type { Ports } from '../ports/ports';

export type ChartPoint = { t: Seconds; navWad: Wad; changeWad: Wad; usd: number; index: number };
export type ChartView = { range: HistoryRange; points: readonly ChartPoint[]; step: boolean; truncated: boolean };

const abortError = () => new DOMException('History request cancelled', 'AbortError');

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(abortError()), { once: true });
    work.then(resolve, reject);
  });
}

export async function getBasketHistory(
  { marketData }: Pick<Ports, 'marketData'>,
  basket: Address,
  range: HistoryRange,
  signal: AbortSignal,
): Promise<ChartView> {
  const history = await untilAborted(marketData.history(basket, range), signal);
  const ordered = history.points.toSorted((a, b) => a.t - b.t).filter((p, i, all) => i === 0 || p.t > (all[i - 1]?.t ?? 0));
  const base = ordered[0]?.navWad ?? 0n;
  const points = ordered.map((p) => ({
    t: p.t,
    navWad: p.navWad,
    changeWad: changeOf(p.navWad, base) ?? 0n,
    usd: wadToNumber(p.navWad),
    index: wadToNumber(indexOf(p.navWad, base) ?? 0n),
  }));
  return { range, points, step: history.step, truncated: history.truncated };
}

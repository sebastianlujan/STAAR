import type { ChartView } from '../../../application/use-cases/getBasketHistory';
import { rangeChange, spreadOf } from '../../../domain/benchmark';
import { formatUsd } from '../../format';

export type ChartMode = 'USD' | 'Index';

const indexFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatOf = (mode: ChartMode) => (value: number) => (mode === 'USD' ? usdFormat.format(value) : indexFormat.format(value));

export const seriesOf = (view: ChartView, mode: ChartMode) => view.points.map((p) => ({ time: p.t, value: mode === 'USD' ? p.usd : p.index }));

export function summaryOf(view: ChartView, mode: ChartMode): string {
  const values = seriesOf(view, mode).map((p) => p.value);
  if (values.length === 0) return `No history for ${view.range}.`;
  const format = formatOf(mode);
  const recent = view.truncated ? ', recent history only' : '';
  return `${view.range}: ${format(values[0] ?? 0)} to ${format(values.at(-1) ?? 0)}, low ${format(Math.min(...values))}, high ${format(Math.max(...values))}, ${values.length} points${recent}.`;
}

// oracle rounds draw as steps, so a short centered mean rounds the corners; the window narrows at run edges so endpoints stay raw and gaps stay gaps
export function smoothed<P extends { value: number | null }>(points: readonly P[], radius = 2): P[] {
  const near = (i: number, r: number) => points.slice(i - r, i + r + 1).map((p) => p.value);
  return points.map((p, i) => {
    if (p.value === null) return p;
    let r = Math.min(radius, i, points.length - 1 - i);
    while (r > 0 && near(i, r).includes(null)) r -= 1;
    const span = near(i, r);
    return { ...p, value: span.reduce<number>((sum, v) => sum + (v ?? 0), 0) / span.length };
  });
}

const signed = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const signedOr = (value: number | null, unit: string) => (value === null ? 'n/a' : `${signed.format(value)}${unit}`);

// both series are rebased to 100, so the change is the last value less 100 and the spread is in index points
export function benchmarkKeys(symbol: string, basket: readonly (number | null)[], spy: readonly (number | null)[]) {
  const [b, s] = [rangeChange(basket), rangeChange(spy)];
  return [
    { symbol: `${symbol} · Basket value ${signedOr(b, '%')}`, token: '--ice' },
    { symbol: `SPY · S&P 500 ETF ${signedOr(s, '%')}`, token: '--copper' },
    { symbol: `Spread ${signedOr(spreadOf(b, s), ' pts')}` },
  ];
}

import type { ChartView } from '../../../application/use-cases/getBasketHistory';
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

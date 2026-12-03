import { describe, expect, it } from 'vitest';
import type { ChartView } from '../../../application/use-cases/getBasketHistory';
import { WAD } from '../../../domain/wad';
import { formatOf, seriesOf, summaryOf } from './chartData';

const point = (t: number, usd: number, index: number) => ({ t, navWad: BigInt(usd) * WAD, changeWad: 0n, usd, index });
const view: ChartView = { range: '1W', points: [point(1, 200, 100), point(2, 250, 125), point(3, 190, 95)], step: true, truncated: true };

describe('chart data', () => {
  it('picks USD or the index series', () => {
    expect(seriesOf(view, 'USD').map((p) => p.value)).toEqual([200, 250, 190]);
    expect(seriesOf(view, 'Index').map((p) => p.value)).toEqual([100, 125, 95]);
  });

  it('formats values per mode', () => {
    expect(formatOf('USD')(1237.5)).toBe('$1,237.50');
    expect(formatOf('Index')(100)).toBe('100.00');
  });

  it('summarizes start, end, extremes and truncation', () => {
    expect(summaryOf(view, 'Index')).toBe('1W: 100.00 to 95.00, low 95.00, high 125.00, 3 points, recent history only.');
    expect(summaryOf({ ...view, points: [] }, 'USD')).toBe('No history for 1W.');
  });
});

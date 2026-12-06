import { describe, expect, it } from 'vitest';
import type { ChartView } from '../../../application/use-cases/getBasketHistory';
import { WAD } from '../../../domain/wad';
import { benchmarkKeys, formatOf, seriesOf, smoothed, summaryOf } from './chartData';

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

  it('labels each line with its change over the range and the spread in points', () => {
    expect(benchmarkKeys('TECH', [100, 125, 112.5], [null, 100, 104.25]).map((k) => k.symbol)).toEqual([
      'TECH · Basket value +12.50%',
      'SPY · S&P 500 ETF +4.25%',
      'Spread +8.25 pts',
    ]);
    expect(benchmarkKeys('TECH', [100, 97], [100, 100]).map((k) => k.symbol)).toEqual(['TECH · Basket value -3.00%', 'SPY · S&P 500 ETF 0.00%', 'Spread -3.00 pts']);
  });

  it('shows no spread when SPY has no rounds in the range', () => {
    expect(benchmarkKeys('TECH', [100, 110], [null, null]).map((k) => k.symbol)).toEqual(['TECH · Basket value +10.00%', 'SPY · S&P 500 ETF n/a', 'Spread n/a']);
  });

  it('smooths a stepped line for display, keeping the times, the endpoints and every gap', () => {
    const line = (values: (number | null)[]) => values.map((value, time) => ({ time, value }));
    const step = smoothed(line([100, 100, 100, 110, 110, 110]));
    expect(step.map((p) => p.time)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(step.map((p) => p.value)).toEqual([100, 100, 104, 106, 110, 110]);
    expect(smoothed(line([100, 100, 120, null, 90, 100])).map((p) => p.value)).toEqual([100, 320 / 3, 120, null, 90, 100]);
    expect(smoothed(line([100, 102, 104, 106, 108])).map((p) => p.value)).toEqual([100, 102, 104, 106, 108]);
    expect(smoothed([])).toEqual([]);
  });
});

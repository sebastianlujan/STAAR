import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssetDetail } from './AssetDetail';

const base = { symbol: 'NVDA', basket: 'TECH', weight: 0.25, units: '1', backLabel: 'Back to basket', onBack: () => undefined };

describe('AssetDetail', () => {
  it('labels the example fixture in demo', () => {
    const html = renderToStaticMarkup(<AssetDetail {...base} demo />);
    expect(html).toContain('Illustrative asset data');
    expect(html).toContain('Example value / token');
    expect(html).toContain('Example units in one TECH share');
  });

  it('shows live leg prices without example wording and marks short histories Unavailable', () => {
    const history = { value: 181.5, change: 2.5, volatility: null, values: [177, 181.5], dates: ['2026-11-04', '2026-12-04'] as const };
    const html = renderToStaticMarkup(<AssetDetail {...base} history={history} />);
    expect(html).toContain('Value / token');
    expect(html).toContain('$181.50');
    expect(html).toContain('Unavailable');
    expect(html).toContain('Units in one TECH share');
    expect(html).not.toMatch(/Example|example|Illustrative|illustrative/);
  });

  it('waits for the live history before saying it is unavailable', () => {
    expect(renderToStaticMarkup(<AssetDetail {...base} history="loading" />)).toContain('Loading the 1M price history.');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LegLegend } from './LegLegend';

describe('LegLegend', () => {
  it('names every leg with its colour token', () => {
    const html = renderToStaticMarkup(<LegLegend keys={[{ symbol: 'QQQ', token: '--ice' }, { symbol: 'NVDA', token: '--copper' }]} />);
    expect(html).toMatch(/var\(--ice\)[^>]*><\/span>QQQ/);
    expect(html).toMatch(/var\(--copper\)[^>]*><\/span>NVDA/);
  });
});

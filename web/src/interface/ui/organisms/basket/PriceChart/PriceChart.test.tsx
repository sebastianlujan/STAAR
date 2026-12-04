import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PriceChart } from './PriceChart';

describe('PriceChart', () => {
  it('renders a labelled host for the canvas', () => {
    const html = renderToStaticMarkup(<PriceChart points={[]} step format={String} onScrub={() => undefined} label="TECH 1D: summary" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="TECH 1D: summary"');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Sparkline } from './Sparkline';

describe('Sparkline', () => {
  it('renders an svg line and area for a series', () => {
    const html = renderToStaticMarkup(<Sparkline points={[100, 104, 101, 108]} label="NAV, 1 week" />);
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="NAV, 1 week"');
    expect(html.match(/<path/g)).toHaveLength(2);
  });

  it('draws only the baseline when there is nothing to plot', () => {
    for (const points of [[], [100]]) {
      const html = renderToStaticMarkup(<Sparkline points={points} label="NAV" />);
      expect(html).not.toContain('<path');
      expect(html).toContain('<line');
    }
  });

  it('handles a flat series without dividing by zero', () => {
    expect(renderToStaticMarkup(<Sparkline points={[5, 5, 5]} label="flat" />)).not.toContain('NaN');
  });
});

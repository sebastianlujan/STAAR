import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChartDialog } from './ChartDialog';

describe('ChartDialog', () => {
  it('renders a titled native dialog with a close button and the footnote', () => {
    const html = renderToStaticMarkup(
      <ChartDialog open={false} title="TECH price chart" note="Past oracle prices, not a forecast." onClose={() => undefined}>
        <p>chart</p>
      </ChartDialog>,
    );
    expect(html).toContain('<dialog');
    expect(html).toMatch(/<dialog[^>]*aria-labelledby="([^"]+)".*<h2 id="\1"/);
    expect(html).toContain('TECH price chart');
    expect(html).toContain('aria-label="Close full view"');
    expect(html).toContain('Past oracle prices, not a forecast.');
    expect(html).not.toContain('<p>chart</p>');
  });
});

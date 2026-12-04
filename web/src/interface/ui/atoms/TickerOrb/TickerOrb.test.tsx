import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TickerOrb } from './TickerOrb';

describe('TickerOrb', () => {
  it('shows the logo when one is given', () => {
    const html = renderToStaticMarkup(<TickerOrb symbol="NVDA" logo="/logos/nvda.svg" />);
    expect(html).toContain('src="/logos/nvda.svg"');
    expect(html).toContain('aria-label="NVDA"');
  });

  it('falls back to a monogram without a logo', () => {
    const html = renderToStaticMarkup(<TickerOrb symbol="TSLA" />);
    expect(html).toContain('>TS<');
    expect(html).not.toContain('<img');
  });
});

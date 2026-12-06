import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import logos from './tickerLogos.json';
import { logoOf, TickerOrb } from './TickerOrb';

describe('TickerOrb', () => {
  it('shows the logo when one is given', () => {
    const html = renderToStaticMarkup(<TickerOrb symbol="NVDA" logo="/logos/nvda.svg" />);
    expect(html).toContain('src="/logos/nvda.svg"');
    expect(html).toContain('aria-label="NVDA"');
  });

  it('falls back to a monogram for a ticker without a synced logo', () => {
    const html = renderToStaticMarkup(<TickerOrb symbol="ZZZZ" />);
    expect(html).toContain('>ZZ<');
    expect(html).not.toContain('<img');
  });

  it('reads the dollar token as $ until its logo is synced', () => {
    const html = renderToStaticMarkup(<TickerOrb symbol="USDG" logo="" />);
    expect(html).toContain('>$<');
    expect(html).toContain('aria-label="USDG"');
  });

  it('only points at logos the sync script wrote', () => {
    expect(logoOf('ZZZZ')).toBeUndefined();
    for (const ticker of logos) expect(logoOf(ticker)).toBe(`/logos/${ticker}.png`);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuoteRows } from './QuoteRows';

const quote = <QuoteRows receive="996.0 SPY" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient: 'lps' }} priceImpact="0.1%" minReceived="991.0 SPY" />;

describe('QuoteRows', () => {
  it('leads with the estimated amount received, then fee, impact, slippage and minimum', () => {
    const html = renderToStaticMarkup(quote);
    expect(html).toContain('You receive, estimated');
    expect(html).toContain('>996.0 SPY<');
    expect(html).toMatch(/Swap fee · 0.40%.*<dd>4.00 USDG<\/dd>/);
    expect(html).toContain('<dt>Price impact</dt><dd>0.1%</dd>');
    expect(html).toMatch(/Slippage tolerance.*<dd>0.50%<\/dd>/);
    expect(html).toContain('<dt>Minimum received</dt><dd>991.0 SPY</dd>');
    expect(html.match(/<dt>/g)).toHaveLength(4);
  });

  it('puts help buttons on the fee and the slippage tolerance', () => {
    const html = renderToStaticMarkup(quote);
    expect(html).toContain('aria-label="About swap fee"');
    expect(html).toContain('aria-label="About slippage tolerance"');
  });

  it('shows the premium or discount vs value / share, and hides it without one', () => {
    expect(renderToStaticMarkup(<QuoteRows receive="1" fee={{ letter: null, percent: '0.1%', amount: '1', recipient: 'lps' }} priceImpact="0%" minReceived="1" vsNav="+0.4% vs value / share" />)).toContain('+0.4% vs value / share');
    expect(renderToStaticMarkup(quote)).not.toContain('vs value / share');
  });
});

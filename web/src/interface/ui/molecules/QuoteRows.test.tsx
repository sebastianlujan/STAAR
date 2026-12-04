import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuoteRows } from './QuoteRows';

const quote = (recipient: 'lps' | 'seatHolder') => (
  <QuoteRows receive="996.0 SPY" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient }} priceImpact="0.1%" minReceived="991.0 SPY" />
);

describe('QuoteRows', () => {
  it('leads with the amount received, then the fee with its grade, impact and minimum', () => {
    const html = renderToStaticMarkup(quote('lps'));
    expect(html).toContain('You&#x27;ll receive ≈ <strong>996.0 SPY</strong>');
    expect(html).toMatch(/>Fee<\/button>.*<\/dt><dd>C · 0.40% to LPs, 4.00 USDG<\/dd>/);
    expect(html).toMatch(/>Price impact<\/button>/);
    expect(html).toContain('<dt>Min received</dt><dd>991.0 SPY</dd>');
  });

  it('explains the fee and the price impact in tooltips tied to their terms', () => {
    const html = renderToStaticMarkup(quote('lps'));
    expect(html.match(/aria-describedby=/g)).toHaveLength(2);
    expect(html.match(/role="tooltip"/g)).toHaveLength(2);
    expect(html).toContain('risk grade');
    expect(html).toContain('moves the pool price');
  });

  it('shows the premium or discount vs value / share on the receive line, and hides it without one', () => {
    expect(renderToStaticMarkup(<QuoteRows receive="996.0 SPY" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient: 'lps' }} priceImpact="0.1%" minReceived="991.0 SPY" vsNav="+0.4% vs value / share" />)).toContain('<strong>996.0 SPY</strong> · +0.4% vs value / share</p>');
    expect(renderToStaticMarkup(quote('lps'))).not.toContain('vs value / share');
  });

  it('sends the fee to the seat holder when seated', () => {
    expect(renderToStaticMarkup(quote('seatHolder'))).toContain('0.40% to the seat holder, 4.00 USDG');
  });

  it('drops the letter when ungraded', () => {
    expect(renderToStaticMarkup(<QuoteRows receive="1" fee={{ letter: null, percent: '0.1%', amount: '1', recipient: 'lps' }} priceImpact="0%" minReceived="1" />)).toContain('<dd>0.1% to LPs, 1</dd>');
  });

  it('has three detail rows and no manager-fee row', () => {
    expect(renderToStaticMarkup(quote('lps')).match(/<dt>/g)).toHaveLength(3);
    expect(renderToStaticMarkup(quote('lps'))).not.toMatch(/manager/i);
  });
});

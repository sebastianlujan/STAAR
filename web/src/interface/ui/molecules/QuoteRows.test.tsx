import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuoteRows } from './QuoteRows';

const quote = (recipient: 'lps' | 'seatHolder') => (
  <QuoteRows receive="996.0" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient }} priceImpact="0.1%" minReceived="991.0 SPY" />
);

describe('QuoteRows', () => {
  it('collapses the details under a one-line fee and impact summary', () => {
    const html = renderToStaticMarkup(quote('lps'));
    expect(html).toMatch(/<details[^>]*><summary[^>]*>Fee 0.40% · Price impact 0.1%<\/summary>/);
    expect(html).toContain('<dt>Fee</dt><dd>C · 0.40% to LPs, 4.00 USDG</dd>');
    expect(html).toContain('<dt>Price impact</dt><dd>0.1%</dd>');
    expect(html).toContain('<dt>Min received</dt><dd>991.0 SPY</dd>');
  });

  it('explains the fee and the price impact in plain text', () => {
    const html = renderToStaticMarkup(quote('lps'));
    expect(html).not.toContain('role="tooltip"');
    expect(html).toContain('risk grade');
    expect(html).toContain('moves the pool price');
  });

  it('adds the price vs basket value row only when there is one', () => {
    expect(renderToStaticMarkup(<QuoteRows receive="996.0" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient: 'lps' }} priceImpact="0.1%" minReceived="991.0 SPY" vsBasket="0.4% above basket value" />)).toContain('<dt>Price</dt><dd>0.4% above basket value</dd>');
    expect(renderToStaticMarkup(quote('lps'))).not.toContain('<dt>Price</dt>');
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

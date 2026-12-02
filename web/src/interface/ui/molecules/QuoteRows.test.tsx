import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuoteRows } from './QuoteRows';

const quote = (recipient: 'lps' | 'seatHolder') => (
  <QuoteRows receive="996.0 SPY" fee={{ letter: 'C', percent: '0.40%', amount: '4.00 USDG', recipient }} priceImpact="0.1%" minReceived="991.0 SPY" />
);

describe('QuoteRows', () => {
  it('lists the four rows with the fee going to LPs', () => {
    const html = renderToStaticMarkup(quote('lps'));
    expect(html).toContain('You receive');
    expect(html).toContain('0.40% to LPs, 4.00 USDG');
    expect(html).toContain('Grade fee (C)');
    expect(html).toContain('Min received');
  });

  it('sends the fee to the seat holder when seated', () => {
    expect(renderToStaticMarkup(quote('seatHolder'))).toContain('0.40% to the seat holder, 4.00 USDG');
  });

  it('has no manager-fee row', () => {
    expect(renderToStaticMarkup(quote('lps')).match(/<dt>/g)).toHaveLength(4);
    expect(renderToStaticMarkup(quote('lps'))).not.toMatch(/manager/i);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Faq } from './Faq';
import { FinalCta } from '../FinalCta/FinalCta';

describe('Faq', () => {
  const html = renderToStaticMarkup(<Faq />);

  it('leads with what STARR is and whether you can buy today, on native details', () => {
    expect(html.indexOf('What is STARR?')).toBeLessThan(html.indexOf('Can I buy a basket today?'));
    expect(html.indexOf('Can I buy a basket today?')).toBeLessThan(html.indexOf('How is a basket priced?'));
    expect(html.match(/<details/g)).toHaveLength(6);
    expect(html.match(/<summary/g)).toHaveLength(6);
  });

  it('answers leverage and audit plainly without forbidden claims', () => {
    expect(html).toContain('Is there leverage or shorting?');
    expect(html).toMatch(/>No\. A basket is a plain token/);
    expect(html).not.toMatch(/hourly|manager fee|mainnet is live/i);
  });
});

describe('FinalCta', () => {
  it('sends the reader to the app with the three proof facts', () => {
    const html = renderToStaticMarkup(<FinalCta />);
    expect(html).toMatch(/href="\/app"[^>]*>Trade baskets</);
    for (const term of ['Grade fee', 'Seat rent floor', 'LP exits']) expect(html).toContain(`>${term}<`);
  });
});

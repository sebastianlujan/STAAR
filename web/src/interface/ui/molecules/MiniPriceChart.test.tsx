import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { pricesOf } from '../../containers/heroCardProps';
import { MiniPriceChart, priceText } from './MiniPriceChart';

describe('MiniPriceChart', () => {
  it('labels the high, the low and the range in USD', () => {
    const html = renderToStaticMarkup(<MiniPriceChart prices={[1200, 1260.5, 1180.25, 1244.14]} label="TECH NAV" direction="up" />);
    expect(html).toContain('High $1,260.50');
    expect(html).toContain('Low $1,180.25');
    expect(html).toContain('from $1,200.00 to $1,244.14');
    expect(html).toContain('data-direction="up"');
  });

  it('keeps strokes from scaling with the box', () => {
    const html = renderToStaticMarkup(<MiniPriceChart prices={[1, 2, 3]} label="NAV" />);
    expect(html).toContain('preserveAspectRatio="none"');
  });

  it('draws nothing for fewer than two points and never prints NaN', () => {
    for (const prices of [[], [100]]) expect(renderToStaticMarkup(<MiniPriceChart prices={prices} label="NAV" />)).not.toContain('<path');
    expect(renderToStaticMarkup(<MiniPriceChart prices={[5, 5, 5]} label="flat" />)).not.toContain('NaN');
  });

  it('formats prices as USD with two decimals', () => {
    expect(priceText(1244.1)).toBe('$1,244.10');
  });
});

describe('pricesOf', () => {
  it('scales the index so the last point equals the NAV', () => {
    expect(pricesOf([100, 110, 125], 250)).toEqual([200, 220, 250]);
  });

  it('returns no prices for an empty or zero index', () => {
    expect(pricesOf([], 250)).toEqual([]);
    expect(pricesOf([100, 0], 250)).toEqual([]);
  });
});

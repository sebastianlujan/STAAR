import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hero } from './Hero';

describe('Hero', () => {
  const html = renderToStaticMarkup(<Hero />);

  it('renders the two-line headline as text with the app link', () => {
    expect(html).toMatch(/<h1[^>]*>Buy and sell stock baskets\. <span[^>]*>Priced by their risk\.<\/span><\/h1>/);
    expect(html).toContain('A Uniswap v4 basket protocol · Robinhood Chain');
    expect(html).toContain('Basket apps sell the story. STARR prices the risk.');
    expect(html).toContain('One onchain grade sets its swap fee and the rent its curator pays LPs.');
    expect(html).toContain('>Trade baskets<');
    expect(html).toContain('>How the protocol works<');
    expect(html).toContain('href="/app"');
  });

  it('keeps the artwork decorative and low priority', () => {
    expect(html).toContain('/art/hero-observatory.webp');
    expect(html).toMatch(/<img[^>]*alt=""[^>]*fetchPriority="low"/);
    expect(html).not.toMatch(/\.glb|\/scene/);
  });

  it('names the chain and the prototype status without forbidden claims', () => {
    expect(html).toContain('Built for Robinhood Chain · Fork-tested research prototype');
  });

  it('makes none of the forbidden claims', () => {
    expect(html).not.toMatch(/mainnet|audited|calibrated|guaranteed|token you can trade/i);
  });
});

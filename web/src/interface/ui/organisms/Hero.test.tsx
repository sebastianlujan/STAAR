import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hero } from './Hero';

describe('Hero', () => {
  const html = renderToStaticMarkup(<Hero card={null} />);

  it('renders the headline as text with the app link', () => {
    expect(html).toMatch(/<h1[^>]*>Risk, in perspective\. Fees, by design\.<\/h1>/);
    expect(html).toContain('Basket apps sell the story. STARR prices the risk.');
    expect(html).toContain('A worse grade applies at once; a better one takes 5 days.');
    expect(html).toContain('href="/app"');
  });

  it('loads no image or 3D asset', () => {
    expect(html).not.toMatch(/<img|\.glb|\.webp|\/scene/);
  });

  it('makes none of the forbidden claims', () => {
    expect(html).not.toMatch(/mainnet|audited|calibrated|guaranteed|Robinhood|token you can trade/i);
  });
});

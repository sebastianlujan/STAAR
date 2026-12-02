import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hero } from './Hero';

describe('Hero', () => {
  const html = renderToStaticMarkup(<Hero />);

  it('renders the headline as text with the app link', () => {
    expect(html).toMatch(/<h1[^>]*>A basket that grades its own risk\.<\/h1>/);
    expect(html).toContain('href="/app"');
  });

  it('uses the poster as a decorative srcset image and never the GLB', () => {
    expect(html).toContain('poster-1280.webp 1280w');
    expect(html).toContain('poster.webp 2560w');
    expect(html).toContain('alt=""');
    expect(html).not.toContain('.glb');
  });

  it('makes none of the forbidden claims', () => {
    expect(html).not.toMatch(/mainnet|audited|calibrated|guaranteed|Robinhood|token you can trade/i);
  });
});

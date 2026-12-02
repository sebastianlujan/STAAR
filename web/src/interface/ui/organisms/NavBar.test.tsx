import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from './Footer';
import { NavBar } from './NavBar';

describe('NavBar', () => {
  it('links the App button to /app and sticks to the top', () => {
    const html = renderToStaticMarkup(<NavBar />);
    expect(html).toMatch(/<a [^>]*href="\/app"[^>]*>App</);
    expect(html).toContain('<header');
  });

  it('offers each hook callback and the unhooked liquidity note', () => {
    const html = renderToStaticMarkup(<NavBar />);
    for (const id of ['beforeInitialize', 'beforeSwap', 'afterSwap']) expect(html).toContain(`href="#${id}"`);
    expect(html).toContain('afterSwap + return delta');
    expect(html).toContain('Not hooked: liquidity');
    expect(html).toContain('popover');
  });
});

describe('Footer', () => {
  it('carries the trademark, advice and data notices', () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain('trademark');
    expect(html).toContain('Not investment advice');
    expect(html).toContain('DEMO DATA');
  });
});

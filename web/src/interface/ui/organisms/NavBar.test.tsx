import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from './Footer';
import { NavBar } from './NavBar';

describe('NavBar', () => {
  it('links the demo button to /app and sticks to the top', () => {
    const html = renderToStaticMarkup(<NavBar />);
    expect(html).toMatch(/<a [^>]*href="\/app"[^>]*>Explore the demo</);
    expect(html).toContain('<header');
  });

  it('offers the kit links to real anchors', () => {
    const html = renderToStaticMarkup(<NavBar />);
    for (const href of ['#observatory', '#plate-1']) expect(html).toContain(`href="${href}"`);
    expect(html).toContain('>Research<');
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

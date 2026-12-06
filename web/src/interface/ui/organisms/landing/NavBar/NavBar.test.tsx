import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from '../Footer/Footer';
import { NavBar } from './NavBar';

describe('NavBar', () => {
  it('links the demo button to /app and sticks to the top', () => {
    const html = renderToStaticMarkup(<NavBar />);
    expect(html).toMatch(/<a [^>]*href="\/app"[^>]*>Launch app</);
    expect(html).toContain('<header');
  });

  it('shows the Starr wordmark as the home link, with no star glyph', () => {
    const html = renderToStaticMarkup(<NavBar />);
    expect(html).toMatch(/<a [^>]*aria-label="Starr home"[^>]*href="\/"[^>]*>Starr<\/a>/);
    expect(html).not.toContain('<svg');
  });

  it('offers the kit links to real anchors', () => {
    const html = renderToStaticMarkup(<NavBar />);
    for (const href of ['#baskets', '#plate-1']) expect(html).toContain(`href="${href}"`);
    expect(html).toContain('>Docs<');
  });
});

describe('Footer', () => {
  it('carries the trademark, advice and data notices', () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain('trademark');
    expect(html).toContain('Not investment advice');
    expect(html).toContain('DEMO DATA');
    expect(html).toContain('Nothing here is audited');
    expect(html).toContain('Stack on ARRs. A new perspective on liquidity.');
    expect(html).toMatch(/<a [^>]*aria-label="Starr home"[^>]*href="\/"[^>]*>Starr<\/a>/);
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<img');
  });
});

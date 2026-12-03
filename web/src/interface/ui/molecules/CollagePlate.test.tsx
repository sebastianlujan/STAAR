import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollagePlate, plateOf } from './CollagePlate';

describe('plateOf', () => {
  it('maps a known basket to its own plate', () => {
    expect(plateOf('TECH')).toBe('/art/baskets/tech.webp');
    expect(plateOf('CHIPS')).toBe('/art/baskets/chips.webp');
  });

  it('ignores case', () => {
    expect(plateOf('mega')).toBe('/art/baskets/mega.webp');
    expect(plateOf('MeGa')).toBe('/art/baskets/mega.webp');
  });

  it('falls back to the generic plate for any other basket', () => {
    expect(plateOf('BALLAST')).toBe('/art/baskets/generic.webp');
    expect(plateOf('')).toBe('/art/baskets/generic.webp');
  });
});

describe('CollagePlate', () => {
  it('renders decorative, lazy art with the stamp and the basket name', () => {
    const html = renderToStaticMarkup(<CollagePlate symbol="tech" name="Tech" />);
    expect(html).toMatch(/<img[^>]*alt=""[^>]*aria-hidden="true"[^>]*loading="lazy"/);
    expect(html).toContain('PLATE No. 01 · TECH');
    expect(html).toContain('Tech');
  });

  it('loads eagerly as the page hero and numbers unknown baskets 00', () => {
    const html = renderToStaticMarkup(<CollagePlate symbol="MOONSHOT" name="MOONSHOT" priority />);
    expect(html).toContain('loading="eager"');
    expect(html).toContain('PLATE No. 00 · MOONSHOT');
  });
});

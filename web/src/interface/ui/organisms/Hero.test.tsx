import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hero } from './Hero';

describe('Hero', () => {
  const html = renderToStaticMarkup(<Hero />);

  it('keeps the exact promise and the frontier link', () => {
    expect(html).toContain('Fees that reflect risk.');
    expect(html).toContain('href="#frontier"');
    expect(html).not.toMatch(/eyebrow|>Starr</);
  });

  it('keeps the artwork decorative and out of CSS data URLs', () => {
    expect(html).toMatch(/data-depth="\.16" aria-hidden="true"/);
    expect(html).not.toContain('data:');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadHeroCard } from '../../infrastructure/demo/heroSnapshot';
import { HeroContainer, heroCardPropsOf } from './HeroContainer';

describe('hero container', () => {
  it('shows a demo-labelled C basket at 0.031% from the seeded engine', async () => {
    const html = renderToStaticMarkup(await HeroContainer());
    expect(html).toContain('DEMO DATA');
    expect(html).toContain('0.031%');
    expect(html).toContain('>C</span>');
    expect(html).toContain('QQQ');
    expect(html).not.toContain('aria-live');
  });

  it('is deterministic', async () => {
    const [a, b] = await Promise.all([loadHeroCard(), loadHeroCard()]);
    expect(a && heroCardPropsOf(a)).toEqual(b && heroCardPropsOf(b));
    expect((a?.index.length ?? 0) > 2).toBe(true);
  });
});

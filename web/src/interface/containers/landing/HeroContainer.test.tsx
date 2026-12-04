import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadHeroCard } from '../../../infrastructure/demo/heroSnapshot';
import { HeroCard } from '../../ui/organisms/landing/HeroCard/HeroCard';
import { HeroContainer } from './HeroContainer';
import { heroCardPropsOf } from './heroCardProps';

describe('hero container', () => {
  it('shows a demo-labelled C basket at 0.031% from the seeded engine', async () => {
    const html = renderToStaticMarkup(await HeroContainer());
    expect(html).toContain('DEMO DATA');
    expect(html).toContain('0.031%');
    expect(html).toContain('>C</span>');
    expect(html).toContain('QQQ');
    expect(html).not.toContain('aria-live');
    expect(html).toContain('id="baskets"');
    expect(html).toMatch(/href="\/app\/b\/0x[0-9a-f]{40}"[^>]*>Buy</);
    expect(html).toMatch(/href="\/app\/b\/0x[0-9a-f]{40}"[^>]*>Sell</);
    expect(html).toMatch(/href="\/app"[^>]*>All baskets</);
  });

  it('is deterministic', async () => {
    const [a, b] = await Promise.all([loadHeroCard(), loadHeroCard()]);
    expect(a && heroCardPropsOf(a)).toEqual(b && heroCardPropsOf(b));
    expect((a?.index.length ?? 0) > 2).toBe(true);
  });

  it('marks the card live with the basket status when it comes from the fork', async () => {
    const data = await loadHeroCard();
    if (data === null) throw new Error('seeded hero card missing');
    const html = renderToStaticMarkup(<HeroCard {...heroCardPropsOf(data, 'live')} />);
    expect(html).toContain('FORK LIVE');
    expect(html).not.toContain('DEMO DATA');
    expect(html).toContain('Live');
  });
});

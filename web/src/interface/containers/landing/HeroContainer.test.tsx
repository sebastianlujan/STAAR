import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadHeroCard } from '../../../infrastructure/demo/heroSnapshot';
import { HeroCard } from '../../ui/organisms/landing/HeroCard/HeroCard';
import { HeroContainer } from './HeroContainer';
import { heroCardPropsOf } from './heroCardProps';

describe('hero container', () => {
  it('renders the v6.5 landing hero with both actions', () => {
    const html = renderToStaticMarkup(HeroContainer());
    expect(html).toMatch(/<h1[^>]*><span[^>]*>Buy and sell<br\/>stock baskets\.<\/span><\/h1>/);
    expect(html).toContain('Fees that reflect risk.');
    expect(html).toContain('Onchain infrastructure for equity baskets.');
    expect(html).toMatch(/href="\/app"[^>]*>Open app</);
    expect(html).toMatch(/href="#frontier"[^>]*>Explore the frontier</);
    expect(html).toContain('Research prototype · Example data · Unaudited');
    expect(html).not.toMatch(/priced by (their )?risk/i);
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

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BasketShelf } from './BasketShelf';

const vault = `0x${'ab'.repeat(20)}` as const;

describe('BasketShelf', () => {
  it('links each live basket to its page', () => {
    const html = renderToStaticMarkup(<BasketShelf baskets={[{ name: 'TECH', symbol: 'TECH', vault }]} />);
    expect(html).toContain('>TECH<');
    expect(html).toContain(`href="/app/b/${vault}"`);
    expect(html).toContain('id="plate-6"');
  });

  it('marks DEFN (A) and HBETA (D) as illustrative and coming soon', () => {
    const html = renderToStaticMarkup(<BasketShelf baskets={[]} />);
    for (const symbol of ['DEFN', 'HBETA']) expect(html).toContain(`>${symbol}<`);
    expect(html.match(/>Illustrative</g)).toHaveLength(2);
    expect(html.match(/Coming soon/g)).toHaveLength(2);
    expect(html).toContain('Connect to the fork');
  });

  it('lists a live DEFN instead of its illustrative row', () => {
    const html = renderToStaticMarkup(<BasketShelf baskets={[{ name: 'STARR Defensive Basket', symbol: 'DEFN', vault }]} />);
    expect(html).not.toContain('>DEFN<');
    expect(html).toContain('>HBETA<');
    expect(html.match(/>Illustrative</g)).toHaveLength(1);
  });

  it('shows no empty-state note while the config is loading', () => {
    expect(renderToStaticMarkup(<BasketShelf baskets={null} />)).not.toContain('Connect to the fork');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BasketShelf } from './BasketShelf';

const vault = `0x${'ab'.repeat(20)}` as const;

describe('BasketShelf', () => {
  it('links each live basket to its page', () => {
    const html = renderToStaticMarkup(<BasketShelf baskets={[{ name: 'TECH', vault }]} />);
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

  it('shows no empty-state note while the config is loading', () => {
    expect(renderToStaticMarkup(<BasketShelf baskets={null} />)).not.toContain('Connect to the fork');
  });
});

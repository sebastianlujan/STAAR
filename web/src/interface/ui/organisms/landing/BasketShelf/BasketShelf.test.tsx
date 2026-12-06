import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEMO_SHELF } from '../../../../containers/landing/shelfBaskets';
import { BasketShelf } from './BasketShelf';

const vault = `0x${'ab'.repeat(20)}` as const;

describe('BasketShelf', () => {
  it('links each live basket to its page with its thesis', () => {
    const html = renderToStaticMarkup(<BasketShelf demo={false} baskets={[{ key: vault, name: 'Tech', thesis: 'Broad tech.', href: `/app/b/${vault}` }]} />);
    expect(html).toContain('>Tech<');
    expect(html).toContain('Broad tech.');
    expect(html).toContain(`href="/app/b/${vault}"`);
    expect(html).toContain('id="plate-6"');
    expect(html).not.toContain('DEMO DATA');
  });

  it('labels the demo set as demo data and lists no illustrative baskets', () => {
    const html = renderToStaticMarkup(<BasketShelf demo baskets={DEMO_SHELF} />);
    expect(html).toContain('DEMO DATA');
    expect(html.match(/href="\/app"/g)).toHaveLength(5);
    expect(html).not.toContain('Illustrative');
    expect(html).not.toContain('Coming soon');
  });

  it('shows no demo label while the config is loading', () => {
    expect(renderToStaticMarkup(<BasketShelf demo={false} baskets={null} />)).not.toContain('DEMO DATA');
  });
});

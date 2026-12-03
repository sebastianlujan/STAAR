import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Portfolio, type PortfolioProps } from './Portfolio';

const base: PortfolioProps = { empty: false, holdings: [], positions: [], positionsGate: 'live', status: null };
const holding = { key: '0xb01', symbol: 'TECH', balance: '25 TECH', value: '≈ 22,500 USDG at the pool price', buyHref: '/app/b/0xb01?side=buy', sellHref: '/app/b/0xb01?side=sell' };

describe('Portfolio', () => {
  it('points an empty portfolio back to the baskets', () => {
    const html = renderToStaticMarkup(<Portfolio {...base} empty />);
    expect(html).toContain('Nothing here yet');
    expect(html).toContain('href="/app"');
    expect(html).not.toContain('Baskets held');
  });

  it('links each holding to sell and buy, with no per-page demo badge', () => {
    const html = renderToStaticMarkup(<Portfolio {...base} holdings={[holding]} />);
    expect(html).not.toContain('Demo data');
    expect(html).toContain('href="/app/b/0xb01?side=sell"');
    expect(html).toContain('href="/app/b/0xb01?side=buy"');
  });
});

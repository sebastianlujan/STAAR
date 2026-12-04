import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BasketHeader, type BasketHeaderProps } from './BasketHeader';

const props: BasketHeaderProps = {
  symbol: 'TECH',
  about: { name: 'Tech', thesis: 'The Nasdaq-100 fund with NVIDIA and Tesla on top.' },
  nav: '$900.00',
  change: '+1.25%',
  changeLabel: '1D',
  direction: 'up',
  state: 'live',
  grade: { kind: 'graded', notch: 7, letter: 'C' },
  fee: '0.40%',
  swapsOpen: true,
  ageSeconds: 720,
  marketOpen: true,
  pending: null,
};

describe('BasketHeader', () => {
  it('shows name, ticker, grade letter, status, value per share, fee, change and age', () => {
    const html = renderToStaticMarkup(<BasketHeader {...props} />);
    expect(html).toContain('<h1>Tech</h1>');
    expect(html).toContain('>TECH</span>');
    expect(html).toContain('aria-label="Value per share $900.00"');
    expect(html).toContain('0.40%');
    expect(html).toContain('Swaps available');
    expect(html).not.toContain('NAV');
    expect(html).toContain('+1.25%');
    expect(html).toContain('Updated 12 min ago');
    expect(html).toContain('Live');
    expect(html).not.toContain('aria-live');
    expect(html).toContain('src="/art/baskets/tech.webp"');
  });

  it('prefers the constituents over the thesis, and falls back to the ticker without a display name', () => {
    expect(renderToStaticMarkup(<BasketHeader {...props} />)).toContain('The Nasdaq-100 fund');
    expect(renderToStaticMarkup(<BasketHeader {...props} constituents="QQQ · NVDA · TSLA" />)).toContain('QQQ · NVDA · TSLA');
    expect(renderToStaticMarkup(<BasketHeader {...props} about={null} />)).toContain('<h1>TECH</h1>');
  });

  it('keeps the risk grade explanation behind a button, not hover', () => {
    const html = renderToStaticMarkup(<BasketHeader {...props} />);
    expect(html).toMatch(/<button[^>]*aria-label="What the risk grade means"[^>]*aria-expanded="false"/);
    expect(html).toMatch(/<p[^>]*hidden=""[^>]*>The risk grade runs/);
  });

  it('flags a closed market and a pending upgrade', () => {
    const html = renderToStaticMarkup(
      <BasketHeader {...props} marketOpen={false} pending={{ letter: 'B', percent: '0.0127%', remaining: '3 days' }} />,
    );
    expect(html).toContain('Market closed');
    expect(html).toContain('Grade B pending');
  });

  it('is not marked as a rise or fall when there is no direction', () => {
    expect(renderToStaticMarkup(<BasketHeader {...props} direction="flat" change="n/a" />)).toContain('data-direction="flat"');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketsTable, type MarketsTableProps, type MarketsTableRow } from './MarketsTable';

const basket: MarketsTableRow = {
  kind: 'basket',
  key: '0xb01',
  symbol: 'TECH',
  name: 'Tech',
  href: '/app/b/0xb01',
  legs: [{ symbol: 'QQQ', weight: 0.5 }, { symbol: 'NVDA', weight: 0.2 }, { symbol: 'TSLA', weight: 0.3 }],
  nav: '$900.00',
  grade: { kind: 'graded', notch: 7, letter: 'C' },
  fee: '0.031%',
  feeTo: 'LPs',
  state: 'live',
};
const props: MarketsTableProps = {
  rows: [basket, { kind: 'unreadable', key: '0xb02', symbol: 'GONE' }],
  sort: { key: 'nav', dir: 'desc' },
  band: 'all',
  text: '',
  onSort: () => undefined,
  onBand: () => undefined,
  onText: () => undefined,
};

describe('MarketsTable', () => {
  it('links each basket to its page and lists its reference tokens', () => {
    const html = renderToStaticMarkup(<MarketsTable {...props} />);
    expect(html).toContain('href="/app/b/0xb01"');
    expect(html).toContain('QQQ · NVDA · TSLA');
    expect(html).toContain('0.031%');
  });

  it('shows the display name and lists no illustrative baskets', () => {
    const html = renderToStaticMarkup(<MarketsTable {...props} />);
    expect(html).toContain('>Tech<');
    expect(html).not.toContain('Illustrative');
    expect(html).toMatch(/GONE[\s\S]*Unavailable right now/);
  });

  it('offers the reference categories and explains the value and grade columns', () => {
    const html = renderToStaticMarkup(<MarketsTable {...props} category="Technology" />);
    expect(html).toContain('aria-label="Market category"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Technology/);
    expect(html).toContain('Diversifiers');
    expect(html).toContain('aria-label="About value per share"');
    expect(html).toContain('aria-label="About risk grade"');
  });

  it('shows an empty state when nothing matches', () => {
    expect(renderToStaticMarkup(<MarketsTable {...props} rows={[]} text="zz" />)).toContain('No markets match');
  });
});

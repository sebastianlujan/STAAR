import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketsTable, type MarketsTableProps, type MarketsTableRow } from './MarketsTable';

const basket: MarketsTableRow = {
  kind: 'basket',
  key: '0xb01',
  symbol: 'TECH',
  href: '/app/b/0xb01',
  legs: [{ symbol: 'QQQ', weight: 0.5 }, { symbol: 'NVDA', weight: 0.2 }, { symbol: 'TSLA', weight: 0.3 }],
  nav: '$900.00',
  grade: { kind: 'graded', notch: 7, letter: 'C' },
  fee: '0.031%',
  feeTo: 'LPs',
  state: 'live',
};
const props: MarketsTableProps = {
  rows: [basket, { kind: 'illustrative', key: 'DEFN', symbol: 'DEFN' }],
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

  it('marks unbuilt baskets Illustrative and Coming soon', () => {
    const html = renderToStaticMarkup(<MarketsTable {...props} />);
    expect(html).toMatch(/DEFN[\s\S]*Illustrative[\s\S]*Coming soon/);
  });

  it('exposes the active sort to assistive tech', () => {
    const html = renderToStaticMarkup(<MarketsTable {...props} />);
    expect(html).toMatch(/aria-sort="descending"[^>]*><button[^>]*>NAV/);
    expect(html.match(/aria-sort="none"/g)).toHaveLength(2);
  });

  it('shows an empty state when nothing matches', () => {
    expect(renderToStaticMarkup(<MarketsTable {...props} rows={[]} text="zz" />)).toContain('No markets match');
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Portfolio, type PortfolioProps } from './Portfolio';

const base: PortfolioProps = { holdings: [], positions: [], positionsGate: 'live', escrow: 'None', collect: [], busy: false, status: null };
const holding = { key: '0xb01', symbol: 'TECH', balance: '25 TECH', value: '22,500 USDG', href: '/app/b/0xb01' };
const refund = { key: 'refund', kind: 'refund' as const, action: 'Withdraw 12.5 USDG', detail: 'Refund of an outbid seat bid', gate: 'live' as const, onClick: () => undefined };

describe('Portfolio', () => {
  it('starts an empty account at its first basket', () => {
    const html = renderToStaticMarkup(<Portfolio {...base} />);
    expect(html).toContain('Your first basket starts here');
    expect(html).toContain('href="/app/b/TECH"');
  });

  it('opens each holding in its market with separate shares, value and result columns', () => {
    const html = renderToStaticMarkup(<Portfolio {...base} holdings={[holding]} />);
    expect(html).not.toContain('Demo data');
    expect(html).toMatch(/<a [^>]*aria-label="Open TECH"/);
    expect(html).toContain('href="/app/b/0xb01"');
    for (const text of ['Shares', 'Unrealized', 'Valued at the pool price']) expect(html).toContain(text);
  });

  it('lists escrow and claimable refunds under fee rights, and no empty claim placeholders', () => {
    const html = renderToStaticMarkup(<Portfolio {...base} escrow="5 USDG" collect={[refund]} />);
    expect(html).toMatch(/Fee rights.*Pending-bid escrow.*5 USDG.*Withdraw 12.5 USDG/s);
    expect(html).not.toContain('Owed legs');
    expect(html).not.toContain('Nothing owed to you.');
  });
});

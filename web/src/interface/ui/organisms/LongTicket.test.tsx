import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LongTicket, type LongTicketProps } from './LongTicket';

const props: LongTicketProps = {
  symbol: 'TECH',
  payToken: 'USDG',
  amount: '100',
  onAmount: () => undefined,
  rows: { receive: '0.08 TECH', fee: { letter: 'C', percent: '0.031%', amount: '0.031 USDG', recipient: 'lps' }, priceImpact: '0.10%', minReceived: '0.079 TECH' },
  quoteNote: null,
  frozen: null,
  pending: null,
  capability: 'live',
  cta: { label: 'Buy', reason: null, disabled: false, busy: false, onClick: () => undefined },
  status: null,
  open: false,
  onToggle: () => undefined,
};

describe('LongTicket', () => {
  it('shows the quote rows and an enabled call to action', () => {
    const html = renderToStaticMarkup(<LongTicket {...props} />);
    expect(html).toContain('Min received');
    expect(html).toContain('0.031% to LPs');
    expect(html).not.toContain('disabled=""');
  });

  it('frosts the ticket and disables the action when paused', () => {
    const html = renderToStaticMarkup(<LongTicket {...props} frozen={{ reason: 'TSLA is paused.' }} rows={null} quoteNote="Quotes resume" cta={{ ...props.cta, disabled: true, label: 'Buy paused', reason: 'Swaps are paused for safety. LP exits stay open.' }} />);
    expect(html).toContain('data-frozen="true"');
    expect(html).toContain('LP exits open');
    expect(html).toContain('LP exits stay open');
    expect(html).toContain('disabled=""');
  });

  it('marks the preview capability and the open sheet', () => {
    const html = renderToStaticMarkup(<LongTicket {...props} capability="preview" open />);
    expect(html).toContain('Coming soon');
    expect(html).toContain('aria-expanded="true"');
  });
});

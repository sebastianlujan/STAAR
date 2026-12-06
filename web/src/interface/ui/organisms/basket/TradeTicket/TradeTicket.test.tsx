import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TradeTicket, type TradeTicketProps } from './TradeTicket';

const props: TradeTicketProps = {
  title: 'Buy TECH',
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
};

describe('TradeTicket', () => {
  it('shows the quote rows and an enabled call to action', () => {
    const html = renderToStaticMarkup(<TradeTicket {...props} />);
    expect(html).toContain('Minimum received');
    expect(html).toContain('Swap fee · 0.031%');
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Buy<\/button>/);
  });

  it('lists the legs and the balance for a mint', () => {
    const html = renderToStaticMarkup(<TradeTicket {...props} rows={null} balance="Balance 2" label="Shares to mint" listing={[['SPY you deposit', '1.5']]} />);
    expect(html).toContain('SPY you deposit');
    expect(html).toContain('Balance 2');
    expect(html).toContain('Shares to mint');
  });

  it('frosts the ticket and disables the action when paused', () => {
    const html = renderToStaticMarkup(<TradeTicket {...props} frozen={{ reason: 'TSLA is paused.' }} rows={null} quoteNote="Quotes resume" cta={{ ...props.cta, disabled: true, label: 'Buy paused', reason: null }} />);
    expect(html).toContain('data-frozen="true"');
    expect(html).toContain('Trading is paused until price data updates.');
    expect(html).toContain('TSLA is paused.');
    expect(html).toMatch(/disabled=""[^>]*>Buy paused/);
    expect(html).not.toContain('Refresh grade');
  });

  it('offers a grade refresh and the in-kind way out while paused', () => {
    const frozen = { reason: 'Grade not refreshed in 25h.', refresh: { disabled: false, onClick: () => undefined }, onInKind: () => undefined };
    const html = renderToStaticMarkup(<TradeTicket {...props} frozen={frozen} />);
    expect(html).toMatch(/<button[^>]*>Refresh grade<\/button>/);
    expect(html).not.toMatch(/disabled=""[^>]*>Refresh grade/);
    expect(html).toContain('Redeem with assets instead');
  });

  it('keeps Half and Max visible and disables them until a balance is available', () => {
    expect(renderToStaticMarkup(<TradeTicket {...props} fill={{ half: () => undefined, max: () => undefined }} />)).toMatch(/>Half<\/button>.*>Max<\/button>/);
    expect(renderToStaticMarkup(<TradeTicket {...props} />)).toMatch(/disabled=""[^>]*>Max<\/button>/);
  });

  it('marks demo data apart from coming soon', () => {
    expect(renderToStaticMarkup(<TradeTicket {...props} capability="demo" />)).toContain('Demo data');
    expect(renderToStaticMarkup(<TradeTicket {...props} capability="comingSoon" />)).toContain('Coming soon');
  });

  it('keeps the receive block and quote rows with dashes until a quote arrives', () => {
    const html = renderToStaticMarkup(<TradeTicket {...props} rows={null} feePercent="0.31%" quoteNote="Enter an amount to see a quote" />);
    expect(html).toContain('You receive, estimated');
    expect(html).toContain('Enter an amount to see a quote');
    expect(html).toContain('Swap fee · 0.31%');
    expect(html).toContain('Minimum received');
    expect(html.match(/>—</g)).toHaveLength(4);
  });

  it('links the post-trade holding to Portfolio', () => {
    const html = renderToStaticMarkup(<TradeTicket {...props} result={{ text: 'You hold 25.5 TECH', href: '/app/portfolio' }} />);
    expect(html).toContain('You hold 25.5 TECH');
    expect(html).toMatch(/href="\/app\/portfolio"[^>]*>View in Portfolio/);
  });
});

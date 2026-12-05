import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InKindForm, TxOutcome } from './TradeTicketDialog';

const noop = () => undefined;
const form = { symbol: 'TECH', mode: 'mint', onMode: noop, shares: '1', onShares: noop, legs: [{ symbol: 'NVDA', perShare: '1', amount: '1' }], invalid: false, value: '$100.00', reason: null, disabled: false, onReview: noop, onClose: noop } as const;

describe('TxOutcome', () => {
  it('names a demo trade a simulation that sends nothing', () => {
    const html = renderToStaticMarkup(<TxOutcome phase={{ kind: 'pending', text: 'Confirm in your wallet.' }} successTitle="Added" simulated onBack={noop} onClose={noop} />);
    expect(html).toContain('SIMULATION');
    expect(html).toContain('Updating example balances');
    expect(html).toContain('No transaction is being sent.');
  });

  it('keeps transaction wording on live data and links to the portfolio', () => {
    expect(renderToStaticMarkup(<TxOutcome phase={{ kind: 'pending', text: 'Confirm in your wallet.' }} successTitle="Added" onBack={noop} onClose={noop} />)).toContain('Sending transaction');
    const done = renderToStaticMarkup(<TxOutcome phase={{ kind: 'success', text: null }} successTitle="Added" onBack={noop} onClose={noop} />);
    expect(done).toContain('>COMPLETE<');
    expect(done).toContain('View portfolio');
    expect(renderToStaticMarkup(<TxOutcome phase={{ kind: 'success', text: null }} successTitle="Added" simulated onBack={noop} onClose={noop} />)).toContain('SIMULATION COMPLETE');
  });
});

describe('InKindForm', () => {
  it('marks the demo as a preview with example units', () => {
    const html = renderToStaticMarkup(<InKindForm {...form} simulated />);
    expect(html).toContain('UNDERLYING ASSETS · PREVIEW ONLY');
    expect(html).toContain('Illustrative underlying value');
    expect(html).toContain('Example units: one token of each asset per share.');
    expect(html).toContain('Close preview');
  });

  it('drops preview and example wording on live data', () => {
    const html = renderToStaticMarkup(<InKindForm {...form} />);
    expect(html).toContain('UNDERLYING ASSETS');
    expect(html).not.toMatch(/PREVIEW|Example|Illustrative|Close preview/);
    expect(html).toContain('A failed redemption transfer may become claimable later.');
  });
});

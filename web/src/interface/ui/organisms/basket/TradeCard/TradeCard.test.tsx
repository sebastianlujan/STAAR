import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TradeCard } from './TradeCard';

describe('TradeCard', () => {
  it('renders the tabs, body, in-kind link and one paused button while frozen', () => {
    const html = renderToStaticMarkup(
      <TradeCard label="Buy TECH" tabs="tabs" difficulty="Easy" footer={<button type="button">Trade in kind (mint / redeem)</button>} frozen open={false} onOpen={() => undefined} onClose={() => undefined}>
        body
      </TradeCard>,
    );
    expect(html).toContain('aria-label="Buy TECH ticket"');
    expect(html).toContain('data-open="false"');
    expect(html).toContain('data-frozen="true"');
    expect(html).toContain('Trade in kind (mint / redeem)');
    expect(html).toMatch(/disabled=""[^>]*>Swaps paused<\/button>/);
    expect(html).not.toMatch(/>(Buy|Sell)<\/button>/);
  });

  it('labels the mobile price with the basket and offers Buy and Sell while trading', () => {
    const html = renderToStaticMarkup(
      <TradeCard label="Trade TECH" price={{ label: 'TECH value', value: '$101.20' }} tabs="tabs" difficulty="USDG" footer={null} frozen={false} open={false} onOpen={() => undefined} onClose={() => undefined}>
        body
      </TradeCard>,
    );
    expect(html).toContain('TECH value');
    expect(html).toContain('$101.20');
    expect(html).toMatch(/>Buy<\/button>.*>Sell<\/button>/);
  });
});

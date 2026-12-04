import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TradeCard } from './TradeCard';

describe('TradeCard', () => {
  it('renders the tabs, body, in-kind link and the mobile Buy / Sell bar', () => {
    const html = renderToStaticMarkup(
      <TradeCard label="Buy TECH" tabs="tabs" difficulty="Easy" footer={<button type="button">Trade in kind (mint / redeem)</button>} frozen open={false} onOpen={() => undefined} onClose={() => undefined}>
        body
      </TradeCard>,
    );
    expect(html).toContain('aria-label="Buy TECH ticket"');
    expect(html).toContain('data-open="false"');
    expect(html).toContain('data-frozen="true"');
    expect(html).toContain('Trade in kind (mint / redeem)');
    expect(html).toMatch(/>Buy<\/button>.*>Sell<\/button>/);
  });

  it('drops the footer row when there is no footer', () => {
    const html = renderToStaticMarkup(
      <TradeCard label="Short TECH" tabs="tabs" difficulty={null} footer={null} frozen={false} open={false} onOpen={() => undefined} onClose={() => undefined}>
        body
      </TradeCard>,
    );
    expect(html).not.toMatch(/class="[^"]*foot/);
  });
});

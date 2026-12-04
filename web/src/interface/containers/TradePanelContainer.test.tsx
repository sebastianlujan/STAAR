import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RiskView } from '../../application/use-cases/riskView';
import { ServicesProvider } from '../ServicesProvider';
import { TradePanelContainer } from './TradePanelContainer';

const risk = { freeze: { state: 'live' } } as RiskView;
const render = (side?: 'buy' | 'sell') =>
  renderToStaticMarkup(
    <ServicesProvider>
      <TradePanelContainer address="0x0000000000000000000000000000000000000b01" symbol="TECH" navWad={null} risk={risk} side={side} />
    </ServicesProvider>,
  );

describe('TradePanelContainer', () => {
  it('opens on the Long position with the Buy / Sell tabs and the in-kind link', () => {
    const html = render();
    expect(html).toMatch(/aria-label="Position".*aria-pressed="true"[^>]*>Long<.*aria-pressed="false"[^>]*>Short</);
    expect(html).toContain('aria-label="Trade side"');
    expect(html).toContain('aria-label="Buy TECH ticket"');
    expect(html).toContain('Trade in kind (mint / redeem)');
  });

  it('lands a ?side= deep link on Long with that side and the sheet open', () => {
    const html = render('sell');
    expect(html).toContain('aria-label="Sell TECH ticket"');
    expect(html).toContain('data-open="true"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Long</);
  });
});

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
  it('opens on Buy in one Buy / Sell / Short control, with the in-kind link', () => {
    const html = render();
    expect(html).toMatch(/aria-label="Trade side".*aria-pressed="true"[^>]*>Buy<.*aria-pressed="false"[^>]*>Sell<.*aria-pressed="false"[^>]*>Short</);
    expect(html).not.toContain('aria-label="Position"');
    expect(html).toContain('aria-label="Buy TECH ticket"');
    expect(html).toContain('Trade in kind (mint / redeem) <span>Advanced</span>');
    expect(html).not.toContain('Difficulty');
  });

  it('lands a ?side= deep link on that verb with the sheet open', () => {
    const html = render('sell');
    expect(html).toContain('aria-label="Sell TECH ticket"');
    expect(html).toContain('data-open="true"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Sell</);
  });
});

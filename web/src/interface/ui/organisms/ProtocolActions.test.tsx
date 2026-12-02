import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProtocolActions } from './ProtocolActions';

describe('ProtocolActions', () => {
  const html = renderToStaticMarkup(<ProtocolActions />);

  it('lists the six actions with their contract calls', () => {
    for (const title of ['Buy and sell', 'Mint and redeem', 'Provide liquidity', 'Curate', 'Keep it fresh', 'Integrate']) expect(html).toContain(`>${title}<`);
    for (const call of ['vault.mint, vault.redeem', 'factory.createBasket, seat.bid', 'oracle.riskOf(basket)']) expect(html).toContain(call);
  });

  it('links every action the app wires', () => {
    expect(html).not.toContain('Coming soon');
    expect(html).toMatch(/href="\/app\/protocol"[^>]*>Call the keeper functions</);
    expect(html).toMatch(/href="\/app\/protocol"[^>]*>Read the integration snippet</);
    expect(html).toMatch(/href="\/app"[^>]*>Trade in the app</);
    expect(html).toMatch(/href="\/app\/earn"[^>]*>Add or remove liquidity</);
    expect(html).toMatch(/href="\/app\/curate"[^>]*>See the fee-rights seat</);
    expect(html).toContain('id="plate-5"');
  });

  it('makes none of the forbidden claims', () => {
    expect(html).not.toMatch(/hourly|audited|guaranteed|manager fee/i);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CapabilityGate } from './CapabilityGate';

const gate = (capability: 'comingSoon' | 'demo' | 'connect' | 'switch' | 'live') =>
  renderToStaticMarkup(
    <CapabilityGate capability={capability} note="Short selling" href="/adr">
      <button type="button">Open short</button>
    </CapabilityGate>,
  );

describe('CapabilityGate', () => {
  it('hides the control and explains it when unavailable', () => {
    const html = gate('comingSoon');
    expect(html).not.toContain('Open short');
    expect(html).toContain('Coming soon');
    expect(html).toContain('<a href="/adr">Short selling</a>');
  });

  it('shows the control inert with the demo label on demo data', () => {
    const html = gate('demo');
    expect(html).toContain('Open short');
    expect(html).toContain('inert');
    expect(html).toContain('Demo data');
    expect(html).not.toContain('Coming soon');
  });

  it('shows the control inert and asks for the wallet or the network', () => {
    expect(gate('connect')).toContain('Connect a wallet');
    expect(gate('switch')).toContain('Switch to the fork');
    expect(gate('switch')).toContain('inert');
  });

  it('shows a live control with no chip', () => {
    const html = gate('live');
    expect(html).toContain('Open short');
    expect(html).not.toContain('inert');
    expect(html).not.toContain('Coming soon');
  });
});

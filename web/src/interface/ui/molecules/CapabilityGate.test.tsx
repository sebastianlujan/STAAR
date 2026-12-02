import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CapabilityGate } from './CapabilityGate';

const gate = (capability: 'unavailable' | 'preview' | 'live') =>
  renderToStaticMarkup(
    <CapabilityGate capability={capability} note="Short selling" href="/adr">
      <button type="button">Open short</button>
    </CapabilityGate>,
  );

describe('CapabilityGate', () => {
  it('hides the control and explains it when unavailable', () => {
    const html = gate('unavailable');
    expect(html).not.toContain('Open short');
    expect(html).toContain('Coming soon');
    expect(html).toContain('<a href="/adr">Short selling</a>');
  });

  it('shows the control inert with the chip in preview', () => {
    const html = gate('preview');
    expect(html).toContain('Open short');
    expect(html).toContain('inert');
    expect(html).toContain('Coming soon');
  });

  it('shows a live control with no chip', () => {
    const html = gate('live');
    expect(html).toContain('Open short');
    expect(html).not.toContain('inert');
    expect(html).not.toContain('Coming soon');
  });
});

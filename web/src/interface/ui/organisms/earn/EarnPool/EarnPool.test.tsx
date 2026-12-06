import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EarnPool, type EarnPoolProps } from './EarnPool';

const props: EarnPoolProps = {
  symbol: 'TECH',
  name: 'Tech',
  thesis: 'The Nasdaq-100 fund with NVIDIA and Tesla on top.',
  href: '/app/b/0x1',
  seated: true,
  metrics: [{ label: 'Fee now', value: 'B · 0.127%' }],
  legs: ['QQQ', 'NVDA'],
  details: [{ label: 'Pool vs NAV', value: '+0.50%' }],
  tab: null,
  hasPositions: true,
  onTab: () => undefined,
};

describe('EarnPool', () => {
  it('keeps global pool liquidity separate from the user position', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} hasPositions={false} />);
    expect(html).toContain('Your liquidity');
    expect(html).not.toContain('Withdraw');
  });
  it('shows deposit and withdrawal actions for an owned position without inventing a yield', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} />);
    for (const text of ['0.127%', 'LP income now', '>Add liquidity<', '>Withdraw<']) expect(html).toContain(text);
    for (const text of ['Nasdaq-100', 'Pool details', 'Expert']) expect(html).not.toContain(text);
    expect(html).not.toMatch(/AP[RY]|yield/i);
    expect(html).not.toContain('Demo data');
  });

  it('keeps the selected withdrawal and its action dialog attached to the same pool', () => {
    const html = renderToStaticMarkup(
      <EarnPool {...props} tab="Remove">
        <p>form</p>
      </EarnPool>,
    );
    expect(html).toContain('<p>form</p>');
    expect(html).toContain('aria-pressed="true">Withdraw<');
  });
});

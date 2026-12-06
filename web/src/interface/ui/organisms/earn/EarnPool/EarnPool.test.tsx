import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EarnPool, type EarnPoolProps } from './EarnPool';

const props: EarnPoolProps = {
  symbol: 'TECH',
  href: '/app/b/0x1',
  seated: true,
  metrics: [{ label: 'Fee now', value: 'B · 0.127%' }],
  onTab: () => undefined,
};

describe('EarnPool', () => {
  it('shows a compact row with Add liquidity and Withdraw, and no yield figure', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} />);
    for (const text of ['0.127%', 'LP income now', '>Add liquidity<', '>Withdraw<', 'Active seat']) expect(html).toContain(text);
    expect(html).not.toMatch(/AP[RY]|yield/i);
  });

  it('renders the liquidity dialog passed as children', () => {
    const html = renderToStaticMarkup(
      <EarnPool {...props}>
        <p>form</p>
      </EarnPool>,
    );
    expect(html).toContain('<p>form</p>');
  });
});

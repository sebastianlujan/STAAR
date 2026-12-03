import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EarnPool, type EarnPoolProps } from './EarnPool';

const props: EarnPoolProps = {
  symbol: 'TECH',
  name: 'Tech',
  thesis: 'The Nasdaq-100 fund with NVIDIA and Tesla on top.',
  href: '/app/b/0x1',
  demo: false,
  seated: true,
  metrics: [{ label: 'Fee now', value: 'B · 0.127%' }],
  legs: ['QQQ', 'NVDA'],
  details: [{ label: 'Pool vs NAV', value: '+0.50%' }],
};

describe('EarnPool', () => {
  it('shows the thesis, legs, flow, details and the add CTA, and no yield figure', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} />);
    for (const text of ['Nasdaq-100', '>QQQ<', '>NVDA<', 'B · 0.127%', 'Seat holder', 'Pool details', '+0.50%', 'Add liquidity', 'Expert', 'Exits never freeze']) expect(html).toContain(text);
    expect(html).not.toMatch(/AP[RY]|yield/i);
    expect(html).not.toContain('Demo data');
  });

  it('labels demo numbers', () => {
    expect(renderToStaticMarkup(<EarnPool {...props} demo />)).toContain('Demo data');
  });
});

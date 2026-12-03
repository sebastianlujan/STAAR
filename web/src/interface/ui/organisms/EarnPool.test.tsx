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
  tab: null,
  onTab: () => undefined,
};

describe('EarnPool', () => {
  it('closed, shows a compact row with Add and Remove tabs, and no yield figure', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} />);
    for (const text of ['B · 0.127%', '>Add<', '>Remove<']) expect(html).toContain(text);
    for (const text of ['Nasdaq-100', 'Pool details', 'Expert']) expect(html).not.toContain(text);
    expect(html).not.toMatch(/AP[RY]|yield/i);
    expect(html).not.toContain('Demo data');
  });

  it('open, shows the thesis, legs, form, flow and details', () => {
    const html = renderToStaticMarkup(
      <EarnPool {...props} tab="Remove">
        <p>form</p>
      </EarnPool>,
    );
    for (const text of ['Nasdaq-100', '>QQQ<', '>NVDA<', '<p>form</p>', 'Seat holder', 'Pool details', '+0.50%', 'Expert', 'aria-pressed="true">Remove<']) expect(html).toContain(text);
  });

  it('labels demo numbers', () => {
    expect(renderToStaticMarkup(<EarnPool {...props} demo />)).toContain('Demo data');
  });
});

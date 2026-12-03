import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EarnPool, type EarnPoolProps } from './EarnPool';

const props: EarnPoolProps = {
  symbol: 'TECH',
  name: 'Tech',
  href: '/app/b/0x1',
  tvl: '12,000 USDG',
  lpFee: '0.000%',
  seated: true,
  apr: { total: '9.10%', basis: 'basis', segments: [{ key: 'swap', label: 'Swap fees', percent: 0 }, { key: 'rent', label: 'Rent', percent: 9.1 }] },
  rentPaid: '1.25 USDG',
};

describe('EarnPool', () => {
  it('labels the estimate and the exit guarantee', () => {
    const html = renderToStaticMarkup(<EarnPool {...props} />);
    expect(html).toContain('estimate');
    expect(html).toContain('Exits never freeze');
    expect(html).toContain('>Tech<');
    expect(html).toContain('Rent reaches active liquidity only');
    expect(html).toContain('1.25 USDG');
  });

  it('shows no rent while unseated', () => {
    expect(renderToStaticMarkup(<EarnPool {...props} seated={false} rentPaid={null} />)).toContain('None while unseated');
  });
});

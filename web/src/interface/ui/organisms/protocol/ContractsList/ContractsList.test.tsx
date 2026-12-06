import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContractsList } from './ContractsList';

describe('ContractsList', () => {
  it('lists each address with a copy button', () => {
    const html = renderToStaticMarkup(<ContractsList contracts={[{ label: 'Hook', address: '0xfa6f2400a9dB6F2B60fDB02eBC76F0647758EaC4' }]} />);
    expect(html).toContain('0xfa6f2400a9dB6F2B60fDB02eBC76F0647758EaC4');
    expect(html).toContain('aria-label="Copy Hook address"');
  });

  it('says so in demo mode', () => {
    expect(renderToStaticMarkup(<ContractsList contracts={[]} />)).toContain('no contracts are deployed');
  });
});

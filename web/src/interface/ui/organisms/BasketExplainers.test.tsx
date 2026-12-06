import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BasketExplainers } from './BasketExplainers';

const token = '0x0000000000000000000000000000000000000a01' as const;
const html = (share: number | null) => renderToStaticMarkup(<BasketExplainers legs={[{ token, weight: 0.6, share }]} symbols={{ [token]: 'NVDA' }} />);

describe('BasketExplainers', () => {
  it('shows each leg with its allocation and risk share as text', () => {
    const out = html(0.72);
    expect(out).toContain('Allocation');
    expect(out).toContain('NVDA');
    expect(out).toContain('>60.0%<');
    expect(out).toContain('72.0% risk');
    expect(out).not.toContain('Fee by grade');
  });

  it('says when a risk share is unknown instead of drawing one', () => {
    expect(html(null)).toContain('risk n/a');
  });
});

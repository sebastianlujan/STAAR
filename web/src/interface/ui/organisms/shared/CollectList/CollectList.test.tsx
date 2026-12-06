import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollectList } from './CollectList';

const item = { key: 'refund', kind: 'refund' as const, action: 'Withdraw 12.5 USDG', detail: 'Refund of an outbid seat bid', gate: 'live' as const, onClick: () => undefined };

describe('CollectList', () => {
  it('renders nothing when nothing is claimable', () => {
    expect(renderToStaticMarkup(<CollectList items={[]} busy={false} />)).toBe('');
  });

  it('shows each action behind its gate', () => {
    const html = renderToStaticMarkup(<CollectList items={[{ ...item, gate: 'connect' }]} busy={false} />);
    expect(html).toContain('Withdraw 12.5 USDG');
    expect(html).toContain('Connect a wallet');
  });
});

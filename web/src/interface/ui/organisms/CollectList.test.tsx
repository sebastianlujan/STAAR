import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CollectList } from './CollectList';

const item = { key: 'refund', kind: 'refund' as const, action: 'Withdraw 12.5 USDG', detail: 'Refund of an outbid seat bid', gate: 'live' as const, onClick: () => undefined };

describe('CollectList', () => {
  it('gives owed legs, refunds and fees a one-line empty state', () => {
    const html = renderToStaticMarkup(<CollectList items={[]} busy={false} />);
    for (const text of ['Owed legs', 'Nothing owed to you.', 'Seat refunds', 'No outbid bids to refund.', 'Curator fees', 'No seat fees to claim.']) expect(html).toContain(text);
  });

  it('shows each action behind its gate', () => {
    const html = renderToStaticMarkup(<CollectList items={[{ ...item, gate: 'connect' }]} busy={false} />);
    expect(html).toContain('Withdraw 12.5 USDG');
    expect(html).toContain('Connect a wallet');
  });
});

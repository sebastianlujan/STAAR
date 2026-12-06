import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SeatCard, type SeatCardProps } from './SeatCard';

const props: SeatCardProps = {
  symbol: 'TECH',
  name: 'Tech',
  phase: 'term',
  holder: '0xab12...cd34',
  term: { remaining: '23:10:05', length: '24 hours' },
  feeRights: 'While seated the LP fee is 0.',
  auction: { status: 'Term running', timeLeft: null, highBid: '42.00 USDG', rule: 'Each bid must beat the high bid by 5%.' },
  floor: '10.00 USDG per day',
  floorNote: 'Floor set by the grade',
  claims: [{ label: 'Claim 1.5 USDG', onClick: () => undefined }],
  refund: null,
  settle: null,
  busy: false,
  status: null,
};

describe('SeatCard', () => {
  it('shows the holder, countdown, high bid, floor and rule', () => {
    const html = renderToStaticMarkup(<SeatCard {...props} />);
    for (const text of ['0xab12...cd34', '23:10:05', '42.00 USDG', '10.00 USDG per day', 'beat the high bid by 5%', 'Claim 1.5 USDG', '>Tech<']) expect(html).toContain(text);
  });

  it('renders no action row when nothing can be claimed or settled', () => {
    expect(renderToStaticMarkup(<SeatCard {...props} claims={[]} />)).not.toContain('<button');
  });
});

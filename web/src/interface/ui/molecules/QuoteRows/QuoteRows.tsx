import type { FeeRecipient } from '../../../../domain/fee';
import type { Letter } from '../../../../domain/types';
import { RowList } from '../RowList/RowList';

export type QuoteRowsProps = {
  receive: string;
  fee: { letter: Letter | null; percent: string; amount: string; recipient: FeeRecipient };
  priceImpact: string;
  minReceived: string;
};

const RECIPIENT: Record<FeeRecipient, string> = { lps: 'to LPs', seatHolder: 'to the seat holder' };

export function QuoteRows({ receive, fee, priceImpact, minReceived }: QuoteRowsProps) {
  const rows: [string, string][] = [
    ['You receive', receive],
    [`${fee.recipient === 'lps' ? 'LP fee' : 'Seat holder fee'}${fee.letter ? ` (${fee.letter})` : ''}`, `${fee.percent} ${RECIPIENT[fee.recipient]}, ${fee.amount}`],
    ['Price impact', priceImpact],
    ['Min received', minReceived],
  ];
  return <RowList rows={rows} />;
}

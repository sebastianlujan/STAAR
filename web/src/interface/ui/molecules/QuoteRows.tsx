import type { FeeRecipient } from '../../../domain/fee';
import type { Letter } from '../../../domain/types';
import { RowList } from './RowList';
import styles from './QuoteRows.module.css';

export type QuoteRowsProps = {
  receive: string;
  fee: { letter: Letter | null; percent: string; amount: string; recipient: FeeRecipient };
  priceImpact: string;
  minReceived: string;
};

const RECIPIENT: Record<FeeRecipient, string> = { lps: 'to LPs', seatHolder: 'to the seat holder' };

export function QuoteRows({ receive, fee, priceImpact, minReceived }: QuoteRowsProps) {
  const rows: [string, string][] = [
    ['Fee', `${fee.letter ? `${fee.letter} · ` : ''}${fee.percent} ${RECIPIENT[fee.recipient]}, ${fee.amount}`],
    ['Price impact', priceImpact],
    ['Min received', minReceived],
  ];
  return (
    <>
      <p className={styles.receive}>
        You&apos;ll receive ≈ <strong>{receive}</strong>
      </p>
      <RowList rows={rows} />
    </>
  );
}

import type { FeeRecipient } from '../../../domain/fee';
import type { Letter } from '../../../domain/types';
import { RowList } from './RowList';
import styles from './QuoteRows.module.css';

export type QuoteRowsProps = {
  receive: string;
  fee: { letter: Letter | null; percent: string; amount: string; recipient: FeeRecipient };
  priceImpact: string;
  minReceived: string;
  vsBasket?: string | null;
};

const RECIPIENT: Record<FeeRecipient, string> = { lps: 'to LPs', seatHolder: 'to the seat holder' };

// the amount received sits in the receive box; this is the one-line summary that opens to the details
export function QuoteRows({ fee, priceImpact, minReceived, vsBasket }: QuoteRowsProps) {
  const rows: [string, string][] = [
    ['Fee', `${fee.letter ? `${fee.letter} · ` : ''}${fee.percent} ${RECIPIENT[fee.recipient]}, ${fee.amount}`],
    ['Price impact', priceImpact],
    ['Min received', minReceived],
    ...(vsBasket ? [['Price', vsBasket] as [string, string]] : []),
  ];
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>
        Fee {fee.percent} · Price impact {priceImpact}
      </summary>
      <div className={styles.body}>
        <RowList rows={rows} />
        <p className={styles.explain}>
          The fee is set by this basket&apos;s risk grade, not by the trade size. Price impact is how far this trade moves the pool price; larger trades move it more.
        </p>
      </div>
    </details>
  );
}

import type { FeeRecipient } from '../../../domain/fee';
import type { ReactNode } from 'react';
import type { Letter } from '../../../domain/types';
import { Hint } from '../atoms/Hint';
import { RowList } from './RowList';
import styles from './QuoteRows.module.css';

export type QuoteRowsProps = {
  receive: string;
  fee: { letter: Letter | null; percent: string; amount: string; recipient: FeeRecipient };
  priceImpact: string;
  minReceived: string;
  vsNav?: string | null;
};

const RECIPIENT: Record<FeeRecipient, string> = { lps: 'to LPs', seatHolder: 'to the seat holder' };

const FEE_HINT = "A percentage set by this basket's risk grade, not by the trade size.";
const IMPACT_HINT = 'How far this trade moves the pool price. Larger trades move it more.';

export function QuoteRows({ receive, fee, priceImpact, minReceived, vsNav }: QuoteRowsProps) {
  const rows: [ReactNode, string][] = [
    [<Hint term="Fee" text={FEE_HINT} />, `${fee.letter ? `${fee.letter} · ` : ''}${fee.percent} ${RECIPIENT[fee.recipient]}, ${fee.amount}`],
    [<Hint term="Price impact" text={IMPACT_HINT} />, priceImpact],
    ['Min received', minReceived],
  ];
  return (
    <>
      <p className={styles.receive}>
        You&apos;ll receive ≈ <strong>{receive}</strong>
        {vsNav ? ` · ${vsNav}` : null}
      </p>
      <RowList rows={rows} />
    </>
  );
}

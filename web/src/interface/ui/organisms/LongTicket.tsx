import { Button } from '../atoms/Button';
import type { CapabilityValue } from '../atoms/ComingSoon';
import { ComingSoon } from '../atoms/ComingSoon';
import { AmountField } from '../molecules/AmountField';
import { FreezeBanner } from '../molecules/FreezeBanner';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../molecules/PendingUpgradeNote';
import { QuoteRows, type QuoteRowsProps } from '../molecules/QuoteRows';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './LongTicket.module.css';

export type LongTicketProps = {
  symbol: string;
  payToken: string;
  amount: string;
  onAmount: (value: string) => void;
  rows: QuoteRowsProps | null;
  quoteNote: string | null;
  frozen: { reason?: string } | null;
  pending: PendingUpgradeNoteProps | null;
  capability: CapabilityValue;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function LongTicket({ symbol, payToken, amount, onAmount, rows, quoteNote, frozen, pending, capability, cta, status }: LongTicketProps) {
  return (
    <div className={styles.body} data-frozen={frozen !== null}>
      <h2 className={styles.title}>
        Long {symbol}
        <ComingSoon capability={capability} />
      </h2>
      {frozen ? <FreezeBanner reason={frozen.reason} /> : null}
      <div className={styles.form}>
        <AmountField label="You pay" unit={payToken} value={amount} onChange={onAmount} />
        {rows ? <QuoteRows {...rows} /> : <p className={styles.note}>{quoteNote}</p>}
        {pending ? <PendingUpgradeNote {...pending} /> : null}
      </div>
      <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
        {cta.label}
      </Button>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {status ? <TxStatus {...status} /> : null}
    </div>
  );
}

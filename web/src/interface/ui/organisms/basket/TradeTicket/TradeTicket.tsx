import { Button } from '../../../atoms/Button/Button';
import type { GateState } from '../../../atoms/ComingSoon/ComingSoon';
import { ComingSoon } from '../../../atoms/ComingSoon/ComingSoon';
import { AmountField } from '../../../molecules/AmountField/AmountField';
import { FreezeBanner } from '../../../molecules/FreezeBanner/FreezeBanner';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../../../molecules/PendingUpgradeNote/PendingUpgradeNote';
import { RowList } from '../../../molecules/RowList/RowList';
import { QuoteRows, type QuoteRowsProps } from '../../../molecules/QuoteRows/QuoteRows';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import styles from './TradeTicket.module.css';

export type TradeTicketProps = {
  title: string;
  payToken: string;
  label?: string;
  balance?: string;
  listing?: readonly (readonly [string, string])[] | null;
  amount: string;
  onAmount: (value: string) => void;
  rows: QuoteRowsProps | null;
  quoteNote: string | null;
  frozen: { reason?: string } | null;
  pending: PendingUpgradeNoteProps | null;
  capability: GateState;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function TradeTicket({ title, payToken, label = 'You pay', balance, listing, amount, onAmount, rows, quoteNote, frozen, pending, capability, cta, status }: TradeTicketProps) {
  return (
    <div className={styles.body} data-frozen={frozen !== null}>
      <h2 className={styles.title}>
        {title}
        <ComingSoon capability={capability} />
      </h2>
      {frozen ? <FreezeBanner reason={frozen.reason} /> : null}
      <div className={styles.form}>
        <AmountField label={label} unit={payToken} value={amount} onChange={onAmount} hint={balance} />
        {rows ? <QuoteRows {...rows} /> : listing ? <RowList rows={listing} /> : <p className={styles.note}>{quoteNote}</p>}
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

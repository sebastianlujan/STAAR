import { Button } from '../atoms/Button';
import type { GateState } from '../atoms/ComingSoon';
import { ComingSoon } from '../atoms/ComingSoon';
import { AmountField } from '../molecules/AmountField';
import { FreezeBanner } from '../molecules/FreezeBanner';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../molecules/PendingUpgradeNote';
import { RowList } from '../molecules/RowList';
import { QuoteRows, type QuoteRowsProps } from '../molecules/QuoteRows';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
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
  fill?: { half: () => void; max: () => void } | null;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function TradeTicket({ title, payToken, label = 'You pay', balance, listing, amount, onAmount, fill, rows, quoteNote, frozen, pending, capability, cta, status }: TradeTicketProps) {
  return (
    <div className={styles.body} data-frozen={frozen !== null}>
      <h2 className={styles.title}>
        {title}
        <ComingSoon capability={capability} />
      </h2>
      {frozen ? <FreezeBanner reason={frozen.reason} /> : null}
      <div className={styles.form}>
        <AmountField label={label} unit={payToken} value={amount} onChange={onAmount} hint={balance} />
        {fill ? (
          <div className={styles.fill}>
            <Button variant="ghost" onClick={fill.half}>
              Half
            </Button>
            <Button variant="ghost" onClick={fill.max}>
              Max
            </Button>
          </div>
        ) : null}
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

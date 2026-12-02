import { Button } from '../atoms/Button';
import type { CapabilityValue } from '../atoms/ComingSoon';
import { ComingSoon } from '../atoms/ComingSoon';
import { Icon } from '../atoms/Icon';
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
  open: boolean;
  onToggle: () => void;
};

export function LongTicket({ symbol, payToken, amount, onAmount, rows, quoteNote, frozen, pending, capability, cta, status, open, onToggle }: LongTicketProps) {
  return (
    <aside className={styles.ticket} data-open={open} data-frozen={frozen !== null} aria-label={`Long ${symbol} ticket`}>
      <button type="button" className={styles.handle} aria-expanded={open} onClick={onToggle}>
        <span>Long {symbol}</span>
        <Icon name={open ? 'close' : 'basket'} size={18} />
      </button>
      <div className={styles.body}>
        <h2 className={styles.title}>
          Long {symbol}
          <ComingSoon capability={capability} />
        </h2>
        {frozen ? <FreezeBanner reason={frozen.reason} /> : null}
        <div className={styles.form}>
          <label className={styles.field}>
            <span>You pay</span>
            <span className={styles.input}>
              <input inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => onAmount(event.target.value)} />
              <span>{payToken}</span>
            </span>
          </label>
          {rows ? <QuoteRows {...rows} /> : <p className={styles.note}>{quoteNote}</p>}
          {pending ? <PendingUpgradeNote {...pending} /> : null}
        </div>
        <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
          {cta.label}
        </Button>
        {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
        {status ? <TxStatus {...status} /> : null}
      </div>
    </aside>
  );
}

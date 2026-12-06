import Link from 'next/link';
import { Button } from '../../../atoms/Button/Button';
import type { GateState } from '../../../atoms/ComingSoon/ComingSoon';
import { ComingSoon } from '../../../atoms/ComingSoon/ComingSoon';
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
  // refresh: a poke can reopen swaps; onInKind: mint / redeem still work while frozen
  frozen: { reason?: string; refresh?: { disabled: boolean; onClick: () => void } | null; onInKind?: () => void } | null;
  pending: PendingUpgradeNoteProps | null;
  capability: GateState;
  fill?: { half: () => void; max: () => void } | null;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
  // after a settled trade: what the wallet holds now, linked to Portfolio
  result?: { text: string; href: string } | null;
};

export function TradeTicket({ title, payToken, label = 'You pay', balance, listing, amount, onAmount, fill, rows, quoteNote, frozen, pending, capability, cta, status, result }: TradeTicketProps) {
  return (
    <div className={styles.body} data-frozen={frozen !== null}>
      <h2 className={styles.srOnly}>{title}</h2>
      <div className={styles.form}>
        <div>
          <div className={styles.fieldLabel}>
            <span>{label}</span>
            <span>Amount</span>
          </div>
          <label className={styles.amount}>
            <span className={styles.srOnly}>
              {label} in {payToken}
            </span>
            <span className={styles.amountMain}>
              <input inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(event) => onAmount(event.target.value)} />
              <span className={styles.currency}>{payToken}</span>
            </span>
          </label>
          <div className={styles.balance}>
            <span>{balance ?? 'Connect to see balance'}</span>
            {(
              <span>
                <button type="button" disabled={!fill} onClick={fill?.half}>
                  Half
                </button>
                <button type="button" disabled={!fill} onClick={fill?.max}>
                  Max
                </button>
              </span>
            )}
          </div>
        </div>
        {rows ? (
          <div className={styles.quote}>
            <QuoteRows {...rows} />
          </div>
        ) : listing ? <RowList rows={listing} /> : <p className={styles.note}>{quoteNote}</p>}
        {pending ? <PendingUpgradeNote {...pending} /> : null}
      </div>
      {frozen ? (
        <div className={styles.paused}>
          <p className={styles.error}>Trading is paused until price data updates.{frozen.reason ? ` ${frozen.reason}` : ''}</p>
          {frozen.refresh ? (
            <Button variant="ghost" disabled={frozen.refresh.disabled || cta.busy} onClick={frozen.refresh.onClick}>
              Refresh grade
            </Button>
          ) : null}
          {frozen.onInKind ? (
            <button type="button" className={styles.inKind} onClick={frozen.onInKind}>
              Redeem with assets instead
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={styles.cta}>
        <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
          {cta.label}
        </Button>
      </div>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {capability === 'demo' || capability === 'comingSoon' ? <ComingSoon capability={capability} /> : null}
      {status ? <TxStatus {...status} /> : null}
      {result ? (
        <p className={styles.result}>
          {result.text} · <Link href={result.href}>View in Portfolio</Link>
        </p>
      ) : null}
    </div>
  );
}

import Link from 'next/link';
import { Button } from '../atoms/Button';
import type { GateState } from '../atoms/ComingSoon';
import { ComingSoon } from '../atoms/ComingSoon';
import { FreezeBanner } from '../molecules/FreezeBanner';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../molecules/PendingUpgradeNote';
import { RowList } from '../molecules/RowList';
import { QuoteRows, type QuoteRowsProps } from '../molecules/QuoteRows';
import { TokenField } from '../molecules/TokenField';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './TradeTicket.module.css';

export type TradeTicketProps = {
  title: string;
  payToken: string;
  // the token out; null for mint / redeem, which list the legs instead of one receive box
  receiveToken?: string | null;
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
  // a blocked action says why on the button itself
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
  // after a settled trade: what the wallet holds now, linked to Portfolio
  result?: { text: string; href: string } | null;
};

export function TradeTicket({ title, payToken, receiveToken = null, label = 'You pay', balance, listing, amount, onAmount, fill, rows, quoteNote, frozen, pending, capability, cta, status, result }: TradeTicketProps) {
  return (
    <div className={styles.body} data-frozen={frozen !== null}>
      <h2 className={styles.title}>{title}</h2>
      {/* connect / switch are named on the button itself */}
      {capability === 'demo' || capability === 'comingSoon' ? (
        <div className={styles.gate}>
          <ComingSoon capability={capability} />
        </div>
      ) : null}
      {frozen ? (
        <FreezeBanner reason={frozen.reason}>
          {frozen.refresh ? (
            <Button variant="ghost" disabled={frozen.refresh.disabled || cta.busy} onClick={frozen.refresh.onClick}>
              Refresh grade
            </Button>
          ) : null}
          {frozen.onInKind ? (
            <button type="button" className={styles.inKind} onClick={frozen.onInKind}>
              Trade in kind instead
            </button>
          ) : null}
        </FreezeBanner>
      ) : null}
      <div className={styles.form}>
        <div className={styles.boxes}>
          <TokenField label={label} token={payToken} value={amount} onChange={onAmount}>
            {balance || fill ? (
              <p className={styles.balance}>
                <span>{balance}</span>
                {fill ? (
                  <span className={styles.fill}>
                    <button type="button" onClick={fill.half}>
                      50%
                    </button>
                    <button type="button" onClick={fill.max}>
                      Max
                    </button>
                  </span>
                ) : null}
              </p>
            ) : null}
          </TokenField>
          {receiveToken ? (
            <>
              <span className={styles.arrow} aria-hidden="true">
                ↓
              </span>
              <TokenField label="You receive" token={receiveToken} value={rows?.receive ?? ''} />
            </>
          ) : null}
        </div>
        {rows ? <QuoteRows {...rows} /> : listing ? <RowList rows={listing} /> : <p className={styles.note}>{quoteNote}</p>}
        {pending ? <PendingUpgradeNote {...pending} /> : null}
      </div>
      <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
        {cta.disabled && cta.reason ? cta.reason : cta.label}
      </Button>
      {status ? <TxStatus {...status} /> : null}
      {result ? (
        <p className={styles.result}>
          {result.text} · <Link href={result.href}>View in Portfolio</Link>
        </p>
      ) : null}
    </div>
  );
}

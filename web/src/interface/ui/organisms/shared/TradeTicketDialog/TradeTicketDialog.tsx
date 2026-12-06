'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../../atoms/Button';
import { Icon } from '../../../atoms/Icon';
import styles from './TradeTicketDialog.module.css';

export type TxPhase = { kind: 'review' } | { kind: 'pending'; text: string } | { kind: 'success'; text: string | null } | { kind: 'error'; text: string };

export type TradeTicketDialogProps = { open: boolean; label: string; onClose: () => void; wide?: boolean; children: ReactNode; variant?: 'trade' | 'kind' };

// native modal dialog: showModal traps focus, Escape fires close
export function TradeTicketDialog({ open, label, onClose, wide = false, children, variant = 'trade' }: TradeTicketDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={wide ? `${styles.dialog} ${styles.wide}` : styles.dialog} data-variant={variant} aria-label={label} onClose={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      {open ? children : null}
    </dialog>
  );
}

export type DialogHeadProps = { mark: string; title: ReactNode; closeLabel?: string; onClose?: () => void };

export function DialogHead({ mark, title, closeLabel = 'Close', onClose }: DialogHeadProps) {
  return (
    <div className={styles.top}>
      <div>
        {mark ? <div className={styles.mark}>{mark}</div> : null}
        <h2>{title}</h2>
      </div>
      {onClose ? (
        <button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>
          <Icon name="close" size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export type DialogActionsProps = { back: { label: string; onClick: () => void }; next: { label: ReactNode; onClick: () => void; disabled?: boolean } };

export function DialogActions({ back, next }: DialogActionsProps) {
  return (
    <div className={styles.actions}>
      <Button variant="ghost" onClick={back.onClick}>
        {back.label}
      </Button>
      <Button disabled={next.disabled} onClick={next.onClick}>
        {next.label}
      </Button>
    </div>
  );
}

export const DialogNote = ({ children }: { children: ReactNode }) => <p className={styles.note}>{children}</p>;

export const DialogError = ({ children }: { children: ReactNode }) => (
  <p className={styles.error} role="alert">
    {children}
  </p>
);

export type TradeReviewProps = {
  mark?: string;
  title: string;
  payLabel: string;
  pay: string;
  receive: string;
  lines: readonly (readonly [string, string])[];
  note: string;
  reason: string | null;
  confirm: { label: string; disabled: boolean; onClick: () => void };
  onClose: () => void;
};

export function TradeReview({ mark = 'REVIEW', title, payLabel, pay, receive, lines, note, reason, confirm, onClose }: TradeReviewProps) {
  return (
    <>
      <div className={styles.mark}>{mark}</div>
      <DialogHead mark="" title={title} closeLabel="Close review" onClose={onClose} />
      <div className={styles.small}>{payLabel}</div>
      <div className={styles.amount}>{pay}</div>
      <div className={styles.detail}>
        Receive approximately <span className={styles.ice}>{receive}</span>
      </div>
      <dl className={styles.lines}>
        {lines.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <DialogNote>{note}</DialogNote>
      {reason ? <DialogError>{reason}</DialogError> : null}
      <DialogActions back={{ label: 'Back', onClick: onClose }} next={confirm} />
    </>
  );
}

export type TxOutcomeProps = { phase: Exclude<TxPhase, { kind: 'review' }>; successTitle: string; simulated?: boolean; onBack: () => void; onClose: () => void };

// pending, success and error states shared by the trade and in-kind dialogs
export function TxOutcome({ phase, successTitle, simulated = false, onBack, onClose }: TxOutcomeProps) {
  if (phase.kind === 'pending')
    return (
      <div role="status">
        <div className={styles.mark}>{simulated ? 'SIMULATION' : 'TRANSACTION'}</div>
        <h2>
          {simulated ? 'Updating example balances' : 'Sending transaction'}<span className={styles.pendingDot}>…</span>
        </h2>
        <DialogNote>{simulated ? 'No transaction is being sent.' : phase.text}</DialogNote>
      </div>
    );
  if (phase.kind === 'error')
    return (
      <>
        <DialogHead mark="NOT COMPLETED" title="The transaction did not go through" closeLabel="Close" onClose={onClose} />
        <DialogError>{phase.text}</DialogError>
        <DialogActions back={{ label: 'Close', onClick: onClose }} next={{ label: 'Back to review', onClick: onBack }} />
      </>
    );
  return (
    <div role="status">
      <div className={styles.success}>
        <Icon name="check" size={20} aria-hidden="true" />
      </div>
      <div className={styles.mark}>{simulated ? 'SIMULATION COMPLETE' : 'COMPLETE'}</div>
      <h2>{successTitle}</h2>
      <DialogNote>{phase.text ?? 'Reading your new balance…'}</DialogNote>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose}>
          Keep exploring
        </Button>
        <Link className={styles.link} href="/app/portfolio" onClick={onClose}>
          View portfolio <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}

export type KindLeg = { symbol: string; perShare: string; amount: string };

export type InKindFormProps = {
  symbol: string;
  mode: 'mint' | 'redeem';
  onMode: (mode: 'mint' | 'redeem') => void;
  shares: string;
  onShares: (value: string) => void;
  legs: readonly KindLeg[] | null;
  invalid: boolean;
  value: string | null;
  reason: string | null;
  disabled: boolean;
  onReview: () => void;
  onClose: () => void;
  simulated?: boolean;
};

export function InKindForm({ simulated = false, symbol, mode, onMode, shares, onShares, legs, invalid, value, reason, disabled, onReview, onClose }: InKindFormProps) {
  return (
    <>
      <DialogHead mark={simulated ? 'UNDERLYING ASSETS · PREVIEW ONLY' : 'UNDERLYING ASSETS'} title="Create or redeem shares" closeLabel="Close underlying assets" onClose={onClose} />
      <DialogNote>Supply the fixed underlying quantities to mint shares, or redeem shares for those assets. This is separate from trading for USDG.</DialogNote>
      <div className={styles.kindTabs} role="group" aria-label="Underlying asset operation">
        <button type="button" aria-pressed={mode === 'mint'} onClick={() => onMode('mint')}>
          Mint shares
        </button>
        <button type="button" aria-pressed={mode === 'redeem'} onClick={() => onMode('redeem')}>
          Redeem shares
        </button>
      </div>
      <div className={styles.kindQuantity}>
        <label htmlFor="kindShares">{symbol} shares</label>
        <input id="kindShares" inputMode="decimal" autoComplete="off" value={shares} onChange={(event) => onShares(event.target.value)} />
      </div>
      {invalid ? (
        <DialogError>Enter a positive share quantity with up to 18 decimals.</DialogError>
      ) : legs === null ? (
        <DialogNote>Loading the basket legs</DialogNote>
      ) : (
        <>
          <table className={styles.kindTable}>
            <thead>
              <tr>
                <th>Asset</th>
                <th className={styles.right}>Per share</th>
                <th className={styles.right}>{mode === 'mint' ? 'You supply' : 'You receive'}</th>
              </tr>
            </thead>
            <tbody>
              {legs.map((leg) => (
                <tr key={leg.symbol}>
                  <td>{leg.symbol}</td>
                  <td className={styles.right}>{leg.perShare}</td>
                  <td className={styles.right}>
                    {leg.amount} {leg.symbol}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {value ? (
            <div className={styles.value}>
              <span>{simulated ? 'Illustrative underlying value' : 'Underlying value at value per share'}</span>
              <strong>{value}</strong>
            </div>
          ) : null}
        </>
      )}
      <p className={styles.foot}>
        {simulated
          ? 'Example units: one token of each asset per share. Live token balances and approvals are not simulated.'
          : 'Quantities are the basket’s fixed units: minting rounds up, redeeming rounds down. Your wallet approves each asset before a mint.'}{' '}
        A failed redemption transfer may become claimable later.
      </p>
      {reason ? <DialogError>{reason}</DialogError> : null}
      <DialogActions back={{ label: simulated ? 'Close preview' : 'Close', onClick: onClose }} next={{ label: `Review ${mode}`, onClick: onReview, disabled }} />
    </>
  );
}

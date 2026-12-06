'use client';

import { useId } from 'react';
import { Help } from '../../../atoms/Help/Help';
import { Button } from '../../../atoms/Button/Button';
import styles from './LiquidityActionForm.module.css';

export type LiquidityActionFormProps = {
  mode: 'Add' | 'Remove'; amount: string; onAmount: (amount: string) => void; amountLocked: boolean;
  available: string; rows: readonly (readonly [string, string])[]; note: string;
  error: string | null; progress: string | null; busy: boolean;
  confirm: { label: string; disabled: boolean; onClick: () => void }; onClose: () => void;
  alternative?: { label: string; onClick: () => void };
};

export function LiquidityActionForm({ mode, amount, onAmount, amountLocked, available, rows, note, error, progress, busy, confirm, onClose, alternative }: LiquidityActionFormProps) {
  const id = useId();
  const remove = mode === 'Remove';
  return <div className={styles.form}>
    <p className={styles.intro}>{remove ? 'Choose an amount to move from liquidity back to USDG cash.' : 'Choose an amount, check the estimated transfer below, then confirm your deposit.'}</p>
    <label className={styles.label} htmlFor={id}>1. {remove ? 'Withdrawal' : 'Deposit'} amount, USDG <Help topic="liquidity" /></label>
    <input id={id} className={styles.input} type="number" min="0.01" step="0.01" value={amount} disabled={busy || amountLocked} onChange={(event) => onAmount(event.target.value)} />
    <p className={styles.foot}>Available {available}</p>
    <div className={styles.reviewTitle}>2. Review the estimated transfer</div>
    <dl className={styles.review}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className={styles.foot}>{note}</p>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {progress ? <p className={styles.progress} role="status">{progress}</p> : null}
    <div className={styles.actions}>
      <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button disabled={confirm.disabled} loading={busy} onClick={confirm.onClick}>{confirm.label}</Button>
    </div>
    {alternative ? <button type="button" className={styles.alternative} disabled={busy} onClick={alternative.onClick}>{alternative.label}</button> : null}
  </div>;
}

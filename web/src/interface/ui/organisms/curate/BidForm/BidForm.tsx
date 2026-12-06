'use client';

import { useId } from 'react';
import { Button } from '../../../atoms/Button/Button';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import styles from './BidForm.module.css';

export type BidFormProps = {
  amount: string;
  onAmount: (value: string) => void;
  minimum: string;
  unit: string;
  balance: string | null;
  onCancel: () => void;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function BidForm({ amount, onAmount, minimum, unit, balance, onCancel, cta, status }: BidFormProps) {
  const inputId = useId();
  return (
    <section className={styles.form} aria-label="Bid for the seat">
      <p className={styles.intro}>Pay rent for the chance to receive a day’s swap fees. A bid does not buy basket shares or control its assets.</p>
      <label className={styles.label} htmlFor={inputId}>Bid in {unit}</label>
      <input id={inputId} className={styles.input} inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => onAmount(event.target.value)} />
      <p className={styles.note}>Live minimum {minimum} · {balance === null ? 'Connect to see available balance' : `available ${balance}`}</p>
      {cta.reason ? <p className={styles.reason}>{cta.reason}</p> : null}
      <div className={styles.actions}>
        <Button variant="ghost" disabled={cta.busy} onClick={onCancel}>Cancel</Button>
        <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>{cta.label}</Button>
      </div>
      {status ? <TxStatus {...status} /> : null}
    </section>
  );
}

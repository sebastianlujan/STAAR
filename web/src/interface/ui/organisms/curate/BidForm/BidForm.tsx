'use client';

import { useState } from 'react';
import { Button } from '../../../atoms/Button';
import { AmountField } from '../../../molecules/AmountField';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus';
import { ChartDialog } from '../../shared/ChartDialog/ChartDialog';
import styles from './BidForm.module.css';

export type BidFormProps = {
  amount: string;
  onAmount: (value: string) => void;
  minimum: string;
  unit: string;
  preview: string | null;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function BidForm({ amount, onAmount, minimum, unit, preview, cta, status }: BidFormProps) {
  const [reviewing, setReviewing] = useState(false);
  return (
    <section className={styles.form} aria-label="Bid for the seat">
      <h3>Bid for the seat</h3>
      <AmountField label="Rent per day" unit={unit} value={amount} onChange={onAmount} hint={`Minimum ${minimum}`} />
      {preview ? <p className={styles.note}>{preview}</p> : null}
      <Button disabled={cta.disabled} loading={cta.busy} onClick={() => setReviewing(true)}>
        {cta.label}
      </Button>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {status && !reviewing ? <TxStatus {...status} /> : null}
      <ChartDialog open={reviewing} title="Review bid" closeLabel="Back" narrow note="Fork only. The contracts are unaudited." onClose={() => setReviewing(false)}>
        <dl className={styles.review}>
          <div>
            <dt>Rent per day</dt>
            <dd>{`${amount} ${unit}`}</dd>
          </div>
          <div>
            <dt>Live minimum</dt>
            <dd>{minimum}</dd>
          </div>
        </dl>
        {preview ? <p className={styles.note}>{preview}</p> : null}
        <p className={styles.note}>A bid is not an active seat. It is held in escrow until the auction settles; if you are outbid it comes back as a refund to withdraw.</p>
        <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
          Confirm bid
        </Button>
        {status ? <TxStatus {...status} /> : null}
      </ChartDialog>
    </section>
  );
}

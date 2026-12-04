import { Button } from '../../../atoms/Button/Button';
import { AmountField } from '../../../molecules/AmountField/AmountField';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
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
  return (
    <section className={styles.form} aria-label="Bid for the seat">
      <h3>Bid for the seat</h3>
      <AmountField label="Rent per day" unit={unit} value={amount} onChange={onAmount} hint={`Minimum ${minimum}`} />
      {preview ? <p className={styles.note}>{preview}</p> : null}
      <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
        {cta.label}
      </Button>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {status ? <TxStatus {...status} /> : null}
    </section>
  );
}

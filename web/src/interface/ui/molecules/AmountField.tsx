import styles from './AmountField.module.css';

export type AmountFieldProps = { label: string; unit: string; value: string; onChange: (value: string) => void };

export function AmountField({ label, unit, value, onChange }: AmountFieldProps) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.input}>
        <input inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} onChange={(event) => onChange(event.target.value)} />
        <span>{unit}</span>
      </span>
    </label>
  );
}

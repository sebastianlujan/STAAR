import type { ReactNode } from 'react';
import { TickerOrb } from '../atoms/TickerOrb';
import styles from './TokenField.module.css';

export type TokenFieldProps = { label: string; token: string; value: string; onChange?: (value: string) => void; children?: ReactNode };

// a swap box: label, amount and token chip on a filled surface; without onChange it is the read-only receive side
export function TokenField({ label, token, value, onChange, children }: TokenFieldProps) {
  return (
    <div className={styles.box}>
      <label className={styles.field}>
        <span className={styles.label}>{label}</span>
        <span className={styles.row}>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={value}
            readOnly={onChange === undefined}
            onChange={onChange && ((event) => onChange(event.target.value))}
          />
          <span className={styles.chip}>
            <span aria-hidden="true">
              <TickerOrb symbol={token} size={24} />
            </span>
            {token}
          </span>
        </span>
      </label>
      {children}
    </div>
  );
}

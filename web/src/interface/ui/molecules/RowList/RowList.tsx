import type { ReactNode } from 'react';
import styles from './RowList.module.css';

export function RowList({ rows }: { rows: readonly (readonly [ReactNode, string])[] }) {
  return (
    <dl className={styles.rows}>
      {rows.map(([term, value], i) => (
        <div key={i} className={styles.row}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

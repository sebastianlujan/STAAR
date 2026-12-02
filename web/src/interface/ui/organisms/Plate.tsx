import type { ReactNode } from 'react';
import styles from './Plate.module.css';

export type PlateProps = { index: number; numeral: string; title: string; children: ReactNode };

export function Plate({ index, numeral, title, children }: PlateProps) {
  return (
    <section id={`plate-${index}`} className={styles.plate} aria-labelledby={`plate-${index}-title`}>
      <p className={styles.numeral}>Plate {numeral}</p>
      <h2 id={`plate-${index}-title`} className={styles.title}>
        {title}
      </h2>
      <div className={styles.body}>{children}</div>
    </section>
  );
}

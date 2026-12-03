import type { ReactNode } from 'react';
import styles from './Disclosure.module.css';

export type DisclosureProps = { title: ReactNode; className?: string; children: ReactNode };

export function Disclosure({ title, className, children }: DisclosureProps) {
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>
        <h2 className={styles.title}>{title}</h2>
      </summary>
      <div className={className}>{children}</div>
    </details>
  );
}

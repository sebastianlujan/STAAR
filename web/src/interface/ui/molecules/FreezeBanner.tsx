import type { ReactNode } from 'react';
import styles from './FreezeBanner.module.css';

export function FreezeBanner({ reason, children }: { reason?: string; children?: ReactNode }) {
  return (
    <div className={styles.banner} role="status">
      <strong>Paused for safety · exits stay open</strong>
      {reason ? <span className={styles.reason}>{reason}</span> : null}
      {children ? <div className={styles.actions}>{children}</div> : null}
    </div>
  );
}

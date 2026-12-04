import type { FreezeView } from '../../../../domain/freeze';
import styles from './StatusPill.module.css';

export type StatusState = FreezeView['state'];

const LABELS: Record<StatusState, string> = { live: 'Live', freezing: 'Freezing', frozen: 'Paused', cleared: 'Cleared' };

export function StatusPill({ state }: { state: StatusState }) {
  return (
    <span className={styles.pill} data-state={state}>
      <span className={styles.dot} aria-hidden="true" />
      {LABELS[state]}
    </span>
  );
}

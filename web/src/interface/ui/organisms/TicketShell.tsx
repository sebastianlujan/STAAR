import type { ReactNode } from 'react';
import { Icon } from '../atoms/Icon';
import styles from './TicketShell.module.css';

export type TicketShellProps = { side: 'long' | 'short' | 'mint'; label: string; tabs: ReactNode; frozen: boolean; open: boolean; onToggle: () => void; children: ReactNode };

export function TicketShell({ side, label, tabs, frozen, open, onToggle, children }: TicketShellProps) {
  return (
    <aside className={styles.ticket} data-side={side} data-open={open} data-frozen={frozen} aria-label={`${label} ticket`}>
      <button type="button" className={styles.handle} aria-expanded={open} onClick={onToggle}>
        <span>{label}</span>
        <Icon name={open ? 'close' : 'basket'} size={18} />
      </button>
      <div className={styles.tabs}>{tabs}</div>
      <div className={styles.body}>{children}</div>
    </aside>
  );
}

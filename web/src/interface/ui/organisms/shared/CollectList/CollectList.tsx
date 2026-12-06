import { Button } from '../../../atoms/Button';
import type { GateState } from '../../../atoms/ComingSoon';
import { CapabilityGate } from '../../../molecules/CapabilityGate';
import styles from '../Portfolio/Portfolio.module.css';

export type CollectKind = 'owed' | 'refund' | 'fee';
export type CollectItem = { key: string; kind: CollectKind; action: string; detail: string; gate: GateState; onClick: () => void };

// renders only claimable rows; the portfolio places them in their earnings group
export function CollectList({ items, busy }: { items: readonly CollectItem[]; busy: boolean }) {
  if (items.length === 0) return null;
  return (
    <ul className={styles.list}>
      {items.map(({ key, action, detail, gate, onClick }) => (
        <li key={key} className={styles.row}>
          <span className={styles.meta}>{detail}</span>
          <CapabilityGate capability={gate}>
            <Button variant="ghost" disabled={busy} onClick={onClick}>
              {action}
            </Button>
          </CapabilityGate>
        </li>
      ))}
    </ul>
  );
}

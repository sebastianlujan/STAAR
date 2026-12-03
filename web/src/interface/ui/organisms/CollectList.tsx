import { Button } from '../atoms/Button';
import type { GateState } from '../atoms/ComingSoon';
import { CapabilityGate } from '../molecules/CapabilityGate';
import styles from './Portfolio.module.css';

export type CollectItem = { key: string; action: string; detail: string; gate: GateState; onClick: () => void };

export function CollectList({ items, busy }: { items: readonly CollectItem[]; busy: boolean }) {
  if (items.length === 0) return null;
  return (
    <section className={styles.section} aria-label="To collect">
      <h2>To collect</h2>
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
    </section>
  );
}

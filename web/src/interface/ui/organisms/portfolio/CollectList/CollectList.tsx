import { Button } from '../../../atoms/Button/Button';
import type { GateState } from '../../../atoms/ComingSoon/ComingSoon';
import { CapabilityGate } from '../../../molecules/CapabilityGate/CapabilityGate';
import styles from '../Portfolio/Portfolio.module.css';

export type CollectKind = 'owed' | 'refund' | 'fee';
export type CollectItem = { key: string; kind: CollectKind; action: string; detail: string; gate: GateState; onClick: () => void };

const GROUPS: readonly (readonly [CollectKind, string, string])[] = [
  ['owed', 'Owed legs', 'Nothing owed to you.'],
  ['refund', 'Seat refunds', 'No outbid bids to refund.'],
  ['fee', 'Curator fees', 'No seat fees to claim.'],
];

export function CollectList({ items, busy }: { items: readonly CollectItem[]; busy: boolean }) {
  return GROUPS.map(([kind, title, none]) => {
    const rows = items.filter((item) => item.kind === kind);
    return (
      <section key={kind} className={styles.section} aria-label={title}>
        <h3>{title}</h3>
        {rows.length === 0 ? (
          <p className={styles.meta}>{none}</p>
        ) : (
          <ul className={styles.list}>
            {rows.map(({ key, action, detail, gate, onClick }) => (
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
        )}
      </section>
    );
  });
}

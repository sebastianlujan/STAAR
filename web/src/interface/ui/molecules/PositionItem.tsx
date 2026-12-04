import { Button } from '../atoms/Button';
import styles from './PositionItem.module.css';

export type PositionItemProps = { id: string; liquidity: string; range: string; inRange: boolean; disabled: boolean; onRemove: () => void; onClaim?: () => void };

export function PositionItem({ id, liquidity, range, inRange, disabled, onRemove, onClaim }: PositionItemProps) {
  return (
    <li className={styles.item}>
      <div className={styles.body}>
        <span className={styles.title}>
          Position {id}
          <span className={styles.badge} data-in-range={inRange}>
            {inRange ? 'In range' : 'Out of range'}
          </span>
        </span>
        <span className={styles.meta}>
          Liquidity {liquidity} · {range}
        </span>
      </div>
      {onClaim ? (
        <Button variant="ghost" disabled={disabled} onClick={onClaim}>
          Claim income
        </Button>
      ) : null}
      <Button variant="ghost" disabled={disabled} onClick={onRemove}>
        Withdraw
      </Button>
    </li>
  );
}

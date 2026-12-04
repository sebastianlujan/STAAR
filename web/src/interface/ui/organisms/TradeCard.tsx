import type { ReactNode } from 'react';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';
import styles from './TradeCard.module.css';

export type TradeSide = 'buy' | 'sell';

export type TradeCardProps = {
  label: string;
  tabs: ReactNode;
  difficulty: ReactNode;
  footer: ReactNode;
  frozen: boolean;
  open: boolean;
  onOpen: (side: TradeSide) => void;
  onClose: () => void;
  children: ReactNode;
};

// desktop: a sticky card; below 950px: a bottom sheet opened from the sticky Buy / Sell bar
export function TradeCard({ label, tabs, difficulty, footer, frozen, open, onOpen, onClose, children }: TradeCardProps) {
  return (
    <>
      <aside className={styles.card} data-open={open} data-frozen={frozen} aria-label={`${label} ticket`}>
        <div className={styles.head}>
          <h2>{label}</h2>
          {difficulty}
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className={styles.tabs}>{tabs}</div>
        <div className={styles.body}>{children}</div>
        <div className={styles.foot}>{footer}</div>
      </aside>
      <div className={styles.bar}>
        <Button onClick={() => onOpen('buy')}>Buy</Button>
        <Button variant="ghost" onClick={() => onOpen('sell')}>
          Sell
        </Button>
      </div>
    </>
  );
}

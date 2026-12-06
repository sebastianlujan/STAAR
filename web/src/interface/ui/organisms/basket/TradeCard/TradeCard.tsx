'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../../atoms/Button';
import styles from './TradeCard.module.css';

export type TradeSide = 'buy' | 'sell';

export type TradeCardProps = {
  label: string;
  price?: { label: string; value: string };
  tabs: ReactNode;
  difficulty: ReactNode;
  footer: ReactNode;
  frozen: boolean;
  open: boolean;
  onOpen: (side: TradeSide) => void;
  onClose: () => void;
  children: ReactNode;
};

// Desktop uses a sticky card; mobile shortcuts scroll to the inline ticket and focus its amount (prototype jumpTrade).
export function TradeCard({ label, price, tabs, difficulty, footer, frozen, open, onOpen, onClose, children }: TradeCardProps) {
  const ticket = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 760px)').matches) return;
    ticket.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    ticket.current?.querySelector('input')?.focus({ preventScroll: true });
    onClose();
  }, [open, onClose]);
  return (
    <>
      <aside ref={ticket} className={styles.card} data-open={open} data-frozen={frozen} aria-label={`${label} ticket`}>
        <div className={styles.head}>
          <h2>{label}</h2>
          {difficulty}
        </div>
        <div className={styles.tabs}>{tabs}</div>
        <div className={styles.body}>{children}</div>
        <div className={styles.foot}>{footer}</div>
      </aside>
      <div className={styles.bar} role="group" aria-label="Quick trade">
        {price ? <span className={styles.mobilePrice}><span>{price.label}</span><strong>{price.value}</strong></span> : null}
        {frozen ? (
          <Button variant="ghost" disabled>Swaps paused</Button>
        ) : (
          <>
            <Button onClick={() => onOpen('buy')}>Buy</Button>
            <Button variant="ghost" onClick={() => onOpen('sell')}>
              Sell
            </Button>
          </>
        )}
      </div>
    </>
  );
}

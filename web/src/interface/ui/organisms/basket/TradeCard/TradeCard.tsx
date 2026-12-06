'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '../../../atoms/Button/Button';
import { Icon } from '../../../atoms/Icon/Icon';
import styles from './TradeCard.module.css';

export type TradeSide = 'buy' | 'sell';

export type TradeCardProps = {
  label: string;
  price?: string;
  tabs: ReactNode;
  difficulty: ReactNode;
  footer: ReactNode;
  frozen: boolean;
  open: boolean;
  onOpen: (side: TradeSide) => void;
  onClose: () => void;
  children: ReactNode;
};

// Desktop uses a sticky card; mobile shortcuts scroll to the inline trade ticket.
export function TradeCard({ label, price, tabs, difficulty, footer, frozen, open, onOpen, onClose, children }: TradeCardProps) {
  const ticket = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 760px)').matches) return;
    ticket.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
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
      <div className={styles.bar}>{price ? <span className={styles.mobilePrice}><span>Value / share</span><strong>{price}</strong></span> : null}
        <Button disabled={frozen} onClick={() => onOpen('buy')}>{frozen ? 'Paused' : 'Buy'}</Button>
        <Button variant="ghost" disabled={frozen} onClick={() => onOpen('sell')}>
          Sell
        </Button>
      </div>
    </>
  );
}

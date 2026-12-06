'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon/Icon';
import styles from './Help.module.css';

export const HELP = {
  equity: ['Account value', 'The value of recognized account assets. Deposits, pending bids and claims are assets; they are not automatically earnings. Unpriced assets are identified separately.'],
  pnl: ['Basket result', 'The difference between the recognized value of basket holdings and their acquisition cost. Unknown cost basis stays unknown.'],
  cost: ['Acquisition cost', 'The recorded cost of acquiring the position, including its buy fees. Historical transfers and transactions may make the cost basis incomplete.'],
  earnings: ['Returns and earnings', 'Price changes, liquidity fees, rent and fee-rights income are separate results. Claiming income already recognized does not earn it a second time.'],
  liquidity: ['Liquidity', 'A USDG-funded deposit buys basket shares, then adds a full-range position. A withdrawal removes liquidity and converts received shares. Position value uses current pool prices; it is not historical cost or earnings. Each stage must confirm. Unused or partially processed assets stay in your wallet.'],
  seat: ['Fee auctions', 'Bid rent for a temporary right to a basket pool’s swap fees. The winner pays rent to liquidity providers. A bid is escrow until settlement; it does not buy basket shares or change the basket’s assets.'],

  allocation: ['Capital allocation', 'The share of this basket’s reference value held in each asset. Fixed token quantities stay constant; their capital weights move with prices.'],
  riskShare: ['Risk share', 'Each asset’s contribution to modeled basket variance. It is different from capital allocation, and is unavailable when risk inputs cannot support a calculation.'],
  volatility: ['Annualized volatility', 'A measure of variation in returns, annualized under the stated model. It describes variability, not the direction of future returns.'],
  expected: ['Expected annual return', 'A synthetic model assumption used to compare portfolios. It is not a forecast, promised yield or observed performance.'],
  frontier: ['Efficient frontier', 'The modeled mixes with the least variance for each target return, subject to long-only weights summing to one. This comparison never trades or rebalances.'],

  nav: ['Value per share', 'Value per share is the reference value of the underlying assets per basket share, expressed in USD. It is not an executable trade price. Your quote also depends on pool liquidity, fees and price impact.'],
  grade: ['Risk grade', 'The protocol grade summarizes modeled volatility and determines the swap fee. It is not a credit rating or a promise of protection. The comparison model uses separate illustrative assumptions and does not change this grade.'],
  fees: ['Swap fee', 'The fee follows the basket’s applied grade. When no fee-rights seat is active, LPs receive swap fees. During an active seat, its holder receives the fees and LPs receive rent. The live quote determines the exact fee amount and token.'],
  slippage: ['Slippage tolerance', 'The maximum tolerated movement between the quote and execution. The minimum received reflects a 0.50% tolerance here. A transaction below that minimum should revert rather than silently fill.'],
} as const;

export type HelpTopic = keyof typeof HELP;

// an (i) button that opens a short explanation: click, tap or keyboard; Escape or an outside press closes it
export function Help({ topic }: { topic: HelpTopic }) {
  const [title, text] = HELP[topic];
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = popover.current;
    const button = trigger.current;
    if (!open || node === null || button === null) return;
    const rect = button.getBoundingClientRect();
    node.style.left = `${Math.max(16, Math.min(window.innerWidth - node.offsetWidth - 16, rect.left - 12))}px`;
    node.style.top = `${Math.max(16, Math.min(window.innerHeight - node.offsetHeight - 16, rect.bottom + 8))}px`;
    node.focus();
    const down = (event: PointerEvent) => {
      if (event.target instanceof Node && !node.contains(event.target) && !button.contains(event.target)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // keeps an enclosing dialog open: Escape closes only the explanation
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      button.focus();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <span className={styles.help}>
      <button
        ref={trigger}
        type="button"
        className={styles.button}
        aria-label={`About ${title.toLowerCase()}`}
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (open) trigger.current?.focus();
          setOpen(!open);
        }}
      >
        <Icon name="info" size={14} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={popover} className={styles.popover} role="dialog" aria-label={title} tabIndex={-1}>
          <div className={styles.title}>
            <h3>{title}</h3>
            <button
              type="button"
              aria-label="Close explanation"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <Icon name="close" size={14} aria-hidden="true" />
            </button>
          </div>
          <p>{text}</p>
        </div>
      ) : null}
    </span>
  );
}

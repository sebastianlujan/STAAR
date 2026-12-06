'use client';

import { useId, useState, type PointerEvent } from 'react';
import styles from './MiniPriceChart.module.css';

export type MiniPriceChartProps = {
  prices: readonly number[];
  label: string;
  direction?: 'up' | 'down' | 'flat';
};

// vertical padding, in viewBox units, so the line and the high / low labels never touch the edges
const PAD = 12;

// prices are USD per basket share
export const priceText = (price: number) => `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const changeText = (from: number, to: number) => {
  const change = from === 0 ? 0 : ((to - from) / from) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
};

function geometry(prices: readonly number[]) {
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const yOf = (p: number) => PAD + (1 - (p - min) / span) * (100 - 2 * PAD);
  const xOf = (i: number) => (i / (prices.length - 1)) * 100;
  const line = prices.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(2)} ${yOf(p).toFixed(2)}`).join(' ');
  return { min, max, line, xOf, yOf };
}

// a responsive price line: the svg stretches to the box while strokes keep a fixed screen width,
// and the dots, labels and tooltip are html laid over it so they never distort
export function MiniPriceChart({ prices, label, direction = 'flat' }: MiniPriceChartProps) {
  const gradient = `fill-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [hover, setHover] = useState<number | null>(null);
  const first = prices[0];
  const lastIndex = prices.length - 1;
  const latest = prices[lastIndex];
  if (first === undefined || latest === undefined || prices.length < 2) {
    return <div className={styles.chart} role="img" aria-label={label} data-direction={direction} />;
  }

  const { min, max, line, xOf, yOf } = geometry(prices);
  const hovered = hover === null ? undefined : prices[hover];

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
    setHover(Math.round(ratio * lastIndex));
  };

  return (
    <div
      className={styles.chart}
      data-direction={direction}
      role="img"
      aria-label={`${label}: from ${priceText(first)} to ${priceText(latest)}, high ${priceText(max)}, low ${priceText(min)}`}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
    >
      <svg className={styles.svg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className={styles.fillTop} />
            <stop offset="100%" className={styles.fillBottom} />
          </linearGradient>
        </defs>
        <line className={styles.ref} x1="0" x2="100" y1={yOf(max)} y2={yOf(max)} />
        <line className={styles.ref} x1="0" x2="100" y1={yOf(min)} y2={yOf(min)} />
        <path d={`${line} L100 100 L0 100 Z`} fill={`url(#${gradient})`} />
        <path className={styles.line} d={line} />
      </svg>

      <span className={styles.refLabel} style={{ top: `${yOf(max)}%` }}>
        High {priceText(max)}
      </span>
      <span className={styles.refLabel} data-edge="low" style={{ top: `${yOf(min)}%` }}>
        Low {priceText(min)}
      </span>

      <span className={`${styles.dot} ${styles.pulse}`} style={{ left: '100%', top: `${yOf(latest)}%` }} aria-hidden="true" />

      {hover !== null && hovered !== undefined ? (
        <>
          <span className={styles.cross} style={{ left: `${xOf(hover)}%` }} aria-hidden="true" />
          <span className={styles.dot} style={{ left: `${xOf(hover)}%`, top: `${yOf(hovered)}%` }} aria-hidden="true" />
          <span className={styles.tip} style={{ left: `${Math.min(Math.max(xOf(hover), 12), 88)}%` }} aria-hidden="true">
            <strong>{priceText(hovered)}</strong>
            <span>{changeText(first, hovered)} vs. a week ago</span>
          </span>
        </>
      ) : null}
    </div>
  );
}

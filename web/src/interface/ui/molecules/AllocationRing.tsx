import type { ReactNode } from 'react';
import styles from './AllocationRing.module.css';

// color overrides the palette, e.g. with the company's brand color
export type RingSlice = { key: string; value: number; color?: string };

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 1.6;
const PALETTE = 8;

// tokens.css defines --cat-1 … --cat-8; slices past the eighth reuse the palette
export const sliceColor = (i: number): string => `var(--cat-${(i % PALETTE) + 1})`;

// dash lengths along the circle, normalised so slices always close the ring
export function arcsOf(slices: readonly RingSlice[]): { key: string; dash: number; offset: number }[] {
  const total = slices.reduce((sum, s) => sum + Math.max(s.value, 0), 0);
  let start = 0;
  return slices.map(({ key, value }) => {
    const length = total > 0 ? (Math.max(value, 0) / total) * CIRCUMFERENCE : 0;
    const arc = { key, dash: Math.max(length - GAP, 0), offset: -start };
    start += length;
    return arc;
  });
}

export function AllocationRing({ slices, size = 168, children }: { slices: readonly RingSlice[]; size?: number; children?: ReactNode }) {
  return (
    <span className={styles.ring} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <g transform="rotate(-90 50 50)">
          {arcsOf(slices).map(({ key, dash, offset }, i) => (
            <circle
              key={key}
              className={styles.slice}
              cx="50"
              cy="50"
              r={RADIUS}
              stroke={slices[i]?.color ?? sliceColor(i)}
              strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
              strokeDashoffset={offset}
            />
          ))}
        </g>
      </svg>
      {children === undefined ? null : <span className={styles.center}>{children}</span>}
    </span>
  );
}

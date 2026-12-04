import styles from './Sparkline.module.css';

export type SparklineProps = { points: readonly number[]; label: string; width?: number; height?: number };

function pathOf(points: readonly number[], width: number, height: number): string {
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${((i / (points.length - 1)) * width).toFixed(1)} ${(height - ((p - min) / span) * height).toFixed(1)}`)
    .join(' ');
}

export function Sparkline({ points, label, width = 120, height = 32 }: SparklineProps) {
  const line = points.length > 1 ? pathOf(points, width, height) : null;
  return (
    <svg className={styles.sparkline} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label}>
      <line className={styles.baseline} x1="0" y1={height} x2={width} y2={height} />
      {line ? <path className={styles.area} d={`${line} L${width} ${height} L0 ${height} Z`} /> : null}
      {line ? <path className={styles.line} d={line} /> : null}
    </svg>
  );
}

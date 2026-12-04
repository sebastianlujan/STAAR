import styles from './AprBar.module.css';

export type AprSegment = { key: 'swap' | 'rent'; label: string; percent: number | null };
export type AprBarProps = { segments: readonly AprSegment[] };

export function AprBar({ segments }: AprBarProps) {
  const total = segments.reduce((sum, { percent }) => sum + (percent ?? 0), 0);
  const summary = segments.map(({ label, percent }) => `${label} ${percent === null ? 'n/a' : `${percent.toFixed(2)}%`}`).join(', ');
  return (
    <div className={styles.wrap}>
      <div className={styles.bar} role="img" aria-label={`APR estimate: ${summary}`} data-empty={total === 0}>
        {segments.map(({ key, percent }) => (percent ? <span key={key} className={styles.segment} data-kind={key} style={{ flexGrow: percent }} /> : null))}
      </div>
      <ul className={styles.legend}>
        {segments.map(({ key, label, percent }) => (
          <li key={key} data-kind={key}>
            <span className={styles.swatch} aria-hidden="true" />
            {label}
            <b>{percent === null ? 'n/a' : `${percent.toFixed(2)}%`}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

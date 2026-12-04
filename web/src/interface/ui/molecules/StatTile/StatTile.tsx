import styles from './StatTile.module.css';

export type StatTileProps = { label: string; value: string; hint?: string };

export function StatTile({ label, value, hint }: StatTileProps) {
  return (
    <dl className={styles.tile}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{value}</dd>
      {hint ? <dd className={styles.hint}>{hint}</dd> : null}
    </dl>
  );
}

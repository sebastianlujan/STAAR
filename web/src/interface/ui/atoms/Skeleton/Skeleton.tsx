import styles from './Skeleton.module.css';

export type SkeletonProps = { lines?: number; label: string };

export function Skeleton({ lines = 3, label }: SkeletonProps) {
  return (
    <div className={styles.block} aria-busy="true">
      <span className={styles.label}>{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.line} aria-hidden="true" />
      ))}
    </div>
  );
}

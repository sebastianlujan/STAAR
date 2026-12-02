import styles from './FreezeBanner.module.css';

export function FreezeBanner({ reason }: { reason?: string }) {
  return (
    <div className={styles.banner} role="status">
      <strong>Paused for safety · LP exits open</strong>
      {reason ? <span className={styles.reason}>{reason}</span> : null}
    </div>
  );
}

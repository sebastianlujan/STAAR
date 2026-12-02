import styles from './OrbitalDivider.module.css';

export function OrbitalDivider() {
  return <img className={styles.divider} src="/decorative/orbital-divider.svg" alt="" width={1200} height={80} aria-hidden="true" loading="lazy" decoding="async" />;
}

import styles from './HeroIndexLine.module.css';

const STEPS = '0,40 60,40 60,34 120,34 120,44 180,44 180,26 240,26 240,30 300,30 300,16 360,16';

export function HeroIndexLine() {
  return (
    <svg className={styles.line} viewBox="0 0 360 60" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={STEPS} />
    </svg>
  );
}

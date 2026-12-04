import styles from './FeeLadder.module.css';

export type FeeRung = { letter: string; fee: string; height: number; state: 'applied' | 'open' | 'planned' };

export function FeeLadder({ symbol, rungs }: { symbol: string; rungs: readonly FeeRung[] }) {
  return (
    <section className={styles.section} aria-label={`${symbol} fee ladder`}>
      <h2>Fee ladder</h2>
      <p className={styles.note}>
        One grade sets the fee and the seat rent floor. LP fees are Calibrated (LVR study), not final. A+, B+, C+ and D+ are muted: each needs fundamentals (planned).
      </p>
      <ol className={styles.ladder}>
        {rungs.map(({ letter, fee, height, state }) => (
          <li key={letter} className={styles.rung} data-state={state} aria-current={state === 'applied' ? 'true' : undefined}>
            <span className={styles.fee}>{fee}</span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.bar} style={{ height: `${height}%` }} />
            </span>
            <span className={styles.letter}>{letter}</span>
            {state === 'planned' ? <span className={styles.tag}>planned</span> : null}
            {state === 'applied' ? <span className={styles.tag}>applied</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

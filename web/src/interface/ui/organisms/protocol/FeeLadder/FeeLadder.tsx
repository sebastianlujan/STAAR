import styles from './FeeLadder.module.css';

export type FeeRung = { letter: string; fee: string; height: number; state: 'applied' | 'open' | 'unreachable' };

export function FeeLadder({ symbol, rungs }: { symbol: string; rungs: readonly FeeRung[] }) {
  return (
    <section className={styles.section} aria-label={`${symbol} fee ladder`}>
      <h2>Fee ladder</h2>
      <p className={styles.note}>
        One grade sets the fee and the seat rent floor. LP fees are set from a price-risk study, not final. A+, B+, C+ and D+ are dimmed: the oracle cannot reach them yet.
      </p>
      <ol className={styles.ladder}>
        {rungs.map(({ letter, fee, height, state }) => (
          <li key={letter} className={styles.rung} data-state={state} aria-current={state === 'applied' ? 'true' : undefined}>
            <span className={styles.fee}>{fee}</span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.bar} style={{ height: `${height}%` }} />
            </span>
            <span className={styles.letter}>{letter}</span>
            {state === 'unreachable' ? <span className={styles.tag}>not reachable</span> : null}
            {state === 'applied' ? <span className={styles.tag}>applied</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

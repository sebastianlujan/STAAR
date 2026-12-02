import { feePercent, feeText } from '../../../domain/fee';
import type { ExplainerView } from '../../../application/use-cases/explainerView';
import styles from './BasketExplainers.module.css';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export type BasketExplainersProps = { view: ExplainerView; symbols: Readonly<Record<string, string>> };

export function BasketExplainers({ view, symbols }: BasketExplainersProps) {
  const { legs, reason, samples, bars } = view;
  const top = Math.max(...bars.map((b) => b.pips));
  return (
    <section className={styles.grid} aria-label="How this basket works">
      <article className={styles.panel}>
        <h2>Inside the basket</h2>
        <p className={styles.legend}>
          <span data-kind="weight">Allocation</span>
          <span data-kind="risk">Risk share</span>
        </p>
        <ul className={styles.rows}>
          {legs.map(({ token, weight, share }) => (
            <li key={token}>
              <span>{symbols[token.toLowerCase()] ?? token.slice(0, 8)}</span>
              <span className={styles.bars} aria-hidden>
                <i data-kind="weight" style={{ width: `${Math.max(weight, 0) * 100}%` }} />
                <i data-kind="risk" style={{ width: `${Math.max(share ?? 0, 0) * 100}%` }} />
              </span>
              <span className={styles.num}>
                {pct(weight)} / {share === null ? 'n/a' : pct(share)}
              </span>
            </li>
          ))}
        </ul>
      </article>
      <article className={styles.panel}>
        <h2>Why this fee</h2>
        {reason === null ? (
          <p className={styles.note}>Not enough price history yet to explain the grade.</p>
        ) : (
          <dl className={styles.facts}>
            <div><dt>Volatility</dt><dd>{pct(reason.vol)}</dd></div>
            <div><dt>Beta to market</dt><dd>{reason.beta.toFixed(2)}</dd></div>
            <div><dt>Samples</dt><dd>{samples}</dd></div>
            <div><dt>Band</dt><dd>{reason.band} ({reason.range})</dd></div>
          </dl>
        )}
        <h3>Fee by grade</h3>
        <p className={styles.note}>Calibrated (LVR study)</p>
        <ul className={styles.fees}>
          {bars.map(({ letter, pips, applied, planned }) => (
            <li key={letter} data-applied={applied} data-planned={planned}>
              <span>{letter}</span>
              <span className={styles.track}>
                <i style={{ width: `${(pips / top) * 100}%` }} />
              </span>
              <span className={styles.num} title={`${feePercent(pips)}%`}>
                {planned ? 'needs fundamentals (planned)' : feeText(pips)}
              </span>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}

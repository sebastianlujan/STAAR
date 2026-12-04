import { CopyButton } from '../../../molecules/CopyButton/CopyButton';
import styles from './IntegratorSnippet.module.css';

export function IntegratorSnippet({ symbol, code }: { symbol: string; code: string | null }) {
  return (
    <section className={styles.section} aria-label="Integrator snippet">
      <h2>Read the grade from your contract or app</h2>
      <p className={styles.note}>Any integrator can read a basket&apos;s grade with one view call. Frozen reads true while swaps are paused for safety.</p>
      {code === null ? (
        <p className={styles.note}>Demo data: connect to the fork to see the snippet with live addresses.</p>
      ) : (
        <div className={styles.block}>
          <div className={styles.bar}>
            <span>{symbol} riskOf(basket) with viem</span>
            <CopyButton text={code} label="snippet" />
          </div>
          <pre className={styles.pre}>
            <code>{code}</code>
          </pre>
        </div>
      )}
    </section>
  );
}

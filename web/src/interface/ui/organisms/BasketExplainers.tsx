import { useId } from 'react';
import type { ExplainerView } from '../../../domain/explain';
import styles from './BasketExplainers.module.css';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const width = (x: number | null) => `${Math.min(Math.max(x ?? 0, 0), 1) * 100}%`;

export type BasketExplainersProps = { legs: ExplainerView['legs']; symbols: Readonly<Record<string, string>>; onOpenAsset?: (symbol: string) => void; title?: string };

export function BasketExplainers({ legs, symbols, onOpenAsset, title = 'Inside the basket' }: BasketExplainersProps) {
  const headingId = useId();
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId}>{title}</h2>
        <p className={styles.legend}>
          <span data-kind="weight">Allocation</span>
          <span data-kind="risk">Risk share</span>
        </p>
      </div>
      <table className={styles.table}>
        <caption className={styles.srOnly}>Capital allocation and risk contribution by asset</caption>
        <thead>
          <tr>
            <th>Asset</th>
            <th className={styles.right}>Allocation</th>
            <th className={styles.right}>Risk share</th>
          </tr>
        </thead>
        <tbody>
          {legs.map(({ token, weight, share }) => {
            const symbol = symbols[token.toLowerCase()] ?? token.slice(0, 8);
            return (
              <tr key={token} data-open={onOpenAsset ? 'true' : undefined} onClick={onOpenAsset ? () => onOpenAsset(symbol) : undefined}>
                <td>
                  {onOpenAsset ? (
                    <button type="button" className={`${styles.asset} ${styles.open}`} aria-label={`Inspect ${symbol}`} onClick={(event) => { event.stopPropagation(); onOpenAsset(symbol); }}>
                      <span className={styles.dot} aria-hidden="true">
                        {symbol.slice(0, 1)}
                      </span>
                      <strong>{symbol}</strong>
                      <span className={styles.chevron} aria-hidden="true">
                        ↗
                      </span>
                    </button>
                  ) : (
                    <span className={styles.asset}>
                      <span className={styles.dot} aria-hidden="true">
                        {symbol.slice(0, 1)}
                      </span>
                      <strong>{symbol}</strong>
                    </span>
                  )}
                </td>
                <td className={styles.bar}>
                  <span>
                    {pct(weight)}
                    <i aria-hidden="true">
                      <b style={{ width: width(weight) }} />
                    </i>
                  </span>
                </td>
                <td className={styles.bar} data-kind="risk">
                  <span>
                    {share === null ? 'n/a' : pct(share)}
                    <i aria-hidden="true">
                      <b style={{ width: width(share) }} />
                    </i>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={styles.foot}>Capital weights use the fork&apos;s reference prices; risk shares come from the grade&apos;s volatility inputs.</p>
    </section>
  );
}

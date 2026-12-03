import type { ExplainerView } from '../../../domain/explain';
import { TickerOrb } from '../atoms/TickerOrb';
import styles from './BasketExplainers.module.css';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const width = (x: number | null) => `${Math.min(Math.max(x ?? 0, 0), 1) * 100}%`;

export type BasketExplainersProps = { legs: ExplainerView['legs']; symbols: Readonly<Record<string, string>> };

export function BasketExplainers({ legs, symbols }: BasketExplainersProps) {
  return (
    <section className={styles.panel} aria-labelledby="inside-basket">
      <h2 id="inside-basket">Inside the basket</h2>
      <p className={styles.legend}>
        <span data-kind="weight">Capital</span>
        <span data-kind="risk">Risk share</span>
      </p>
      <ul className={styles.rows}>
        {legs.map(({ token, weight, share }) => {
          const symbol = symbols[token.toLowerCase()] ?? token.slice(0, 8);
          return (
            <li key={token}>
              <span className={styles.leg}>
                <span aria-hidden="true">
                  <TickerOrb symbol={symbol} size={28} />
                </span>
                {symbol}
              </span>
              <span className={styles.bars} aria-hidden="true">
                <i data-kind="weight" style={{ width: width(weight) }} />
                <i data-kind="risk" style={{ width: width(share) }} />
              </span>
              <span className={styles.num}>
                {pct(weight)} capital · {share === null ? 'risk n/a' : `${pct(share)} risk`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

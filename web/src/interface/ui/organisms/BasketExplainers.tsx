import type { ExplainerView } from '../../../domain/explain';
import { AllocationRing, sliceColor } from '../molecules/AllocationRing';
import styles from './BasketExplainers.module.css';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export type BasketExplainersProps = { legs: ExplainerView['legs']; symbols: Readonly<Record<string, string>> };

export function BasketExplainers({ legs, symbols }: BasketExplainersProps) {
  const rows = legs.map((leg, i) => {
    const symbol = symbols[leg.token.toLowerCase()] ?? leg.token.slice(0, 8);
    return { ...leg, symbol, color: sliceColor(i) };
  });
  return (
    <section className={styles.panel} aria-labelledby="allocation">
      <div className={styles.head}>
        <h2 id="allocation">Allocation</h2>
        <p className={styles.hint}>Share of capital, with each leg&apos;s share of price risk</p>
      </div>
      <div className={styles.body}>
        <AllocationRing size={152} slices={rows.map(({ token, weight, color }) => ({ key: token, value: weight, color }))}>
          <span className={styles.count}>{rows.length}</span>
          <span className={styles.countLabel}>{rows.length === 1 ? 'leg' : 'legs'}</span>
        </AllocationRing>
        <ul className={styles.legend}>
          {rows.map(({ token, symbol, weight, share, color }) => (
            <li key={token}>
              <i className={styles.swatch} style={{ background: color }} aria-hidden="true" />
              <span className={styles.symbol}>{symbol}</span>
              <span className={styles.weight}>{pct(weight)}</span>
              <span className={styles.risk}>{share === null ? 'risk n/a' : `${pct(share)} risk`}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

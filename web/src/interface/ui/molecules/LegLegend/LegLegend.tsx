import styles from './LegLegend.module.css';

export type LegKey = { symbol: string; token?: string };

export function LegLegend({ keys, label = 'Constituents, rebased to 100' }: { keys: readonly LegKey[]; label?: string }) {
  return (
    <ul className={styles.legend} aria-label={label}>
      {keys.map(({ symbol, token }) => (
        <li key={symbol}>
          {token ? <span className={styles.swatch} style={{ background: `var(${token})` }} aria-hidden="true" /> : null}
          {symbol}
        </li>
      ))}
    </ul>
  );
}

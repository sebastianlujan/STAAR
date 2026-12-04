import styles from './LegLegend.module.css';

export type LegKey = { symbol: string; token: string };

export function LegLegend({ keys }: { keys: readonly LegKey[] }) {
  return (
    <ul className={styles.legend} aria-label="Constituents, rebased to 100">
      {keys.map(({ symbol, token }) => (
        <li key={symbol}>
          <span className={styles.swatch} style={{ background: `var(${token})` }} aria-hidden="true" />
          {symbol}
        </li>
      ))}
    </ul>
  );
}

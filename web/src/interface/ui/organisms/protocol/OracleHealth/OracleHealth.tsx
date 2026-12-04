import { Badge } from '../../../atoms/Badge/Badge';
import { StatTile } from '../../../molecules/StatTile/StatTile';
import styles from './OracleHealth.module.css';

export type OracleHealthProps = {
  symbol: string;
  maxAge: string;
  legs: readonly { symbol: string; age: string; stale: boolean; samples: number }[];
  marketSamples: number;
  lastSampled: string;
  reasons: readonly { what: string; fix: string }[];
  stored: string;
  live: string;
  synced: boolean;
};

export function OracleHealth({ symbol, maxAge, legs, marketSamples, lastSampled, reasons, stored, live, synced }: OracleHealthProps) {
  return (
    <section className={styles.section} aria-label={`${symbol} oracle health`}>
      <h2>{symbol} oracle health</h2>
      <div className={styles.stats}>
        <StatTile label="Max feed age" value={maxAge} hint="73 h from Saturday to Monday" />
        <StatTile label="Market samples" value={String(marketSamples)} hint={`Last sampled on ${lastSampled}`} />
        <StatTile label="Stored flag" value={stored} hint={`Live state: ${live}`} />
      </div>
      {synced ? null : <p className={styles.note}>The stored flag differs from the live state. Anyone can refresh the grade to sync it.</p>}
      <table className={styles.table}>
        <caption className={styles.caption}>Feed age per leg against the max age</caption>
        <thead>
          <tr>
            <th scope="col">Leg</th>
            <th scope="col">Feed age</th>
            <th scope="col">Samples</th>
          </tr>
        </thead>
        <tbody>
          {legs.map((leg) => (
            <tr key={leg.symbol}>
              <th scope="row">{leg.symbol}</th>
              <td className={styles.num}>
                {leg.age} {leg.stale ? <Badge tone="down">Stale</Badge> : null}
              </td>
              <td className={styles.num}>{leg.samples}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {reasons.length === 0 ? (
        <p className={styles.note}>No freeze reasons: every check passes.</p>
      ) : (
        <ul className={styles.reasons} aria-label="Freeze reasons">
          {reasons.map(({ what, fix }) => (
            <li key={what}>
              {what} <span className={styles.fix}>{fix}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

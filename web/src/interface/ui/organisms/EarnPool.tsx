import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '../atoms/Badge';
import { Difficulty } from '../atoms/Difficulty';
import { MoneyFlow } from '../molecules/MoneyFlow';
import { StatTile, type StatTileProps } from '../molecules/StatTile';
import styles from './EarnPool.module.css';

export type EarnPoolProps = {
  symbol: string;
  name: string | null;
  thesis: string | null;
  href: string;
  demo: boolean;
  seated: boolean;
  metrics: readonly StatTileProps[];
  legs: readonly string[];
  details: readonly { label: string; value: string }[];
  children?: ReactNode;
};

export function EarnPool({ symbol, name, thesis, href, demo, seated, metrics, legs, details, children }: EarnPoolProps) {
  return (
    <article className={styles.pool} aria-label={`${symbol} pool`}>
      <header className={styles.head}>
        <h2>
          <Link href={href}>{symbol}</Link> / USDG {name ? <span className={styles.name}>{name}</span> : null}
        </h2>
        {demo ? <Badge tone="accent">Demo data</Badge> : null}
        <Badge tone="up">Exits never freeze</Badge>
        <Difficulty action="lp" />
      </header>
      {thesis ? <p className={styles.thesis}>{thesis}</p> : null}
      <div className={styles.stats}>
        {metrics.map((metric) => (
          <StatTile key={metric.label} {...metric} />
        ))}
      </div>
      {legs.length > 0 ? (
        <ul className={styles.legs} aria-label="Legs">
          {legs.map((leg) => (
            <li key={leg}>{leg}</li>
          ))}
        </ul>
      ) : null}
      <MoneyFlow symbol={symbol} seated={seated} />
      <details className={styles.details}>
        <summary>Pool details</summary>
        <dl>
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <p className={styles.note}>Rent reaches active liquidity only: keep your range around the current price. Your positions and Remove are in the same panel.</p>
      <details className={styles.add}>
        <summary className={styles.cta}>Add liquidity</summary>
        {children}
      </details>
    </article>
  );
}

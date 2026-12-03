import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '../atoms/Badge';
import { Difficulty } from '../atoms/Difficulty';
import { MoneyFlow } from '../molecules/MoneyFlow';
import { RangeTabs } from '../molecules/RangeTabs';
import type { StatTileProps } from '../molecules/StatTile';
import styles from './EarnPool.module.css';

export const POOL_TABS = ['Add', 'Remove'] as const;
export type PoolTab = (typeof POOL_TABS)[number];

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
  tab: PoolTab | null;
  onTab: (tab: PoolTab | null) => void;
  children?: ReactNode;
};

export function EarnPool({ symbol, name, thesis, href, demo, seated, metrics, legs, details, tab, onTab, children }: EarnPoolProps) {
  return (
    <article className={styles.pool} aria-label={`${symbol} pool`}>
      <header className={styles.head}>
        <h2>
          <Link href={href}>{symbol}</Link> / USDG {name ? <span className={styles.name}>{name}</span> : null}
        </h2>
        {demo ? <Badge tone="accent">Demo data</Badge> : null}
      </header>
      <dl className={styles.row}>
        {metrics.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <RangeTabs ranges={POOL_TABS} active={tab} onSelect={(next) => onTab(next === tab ? null : next)} label={`${symbol} liquidity`} />
      {tab === null ? null : (
        <div className={styles.panel}>
          <Difficulty action="lp" />
          {thesis ? <p className={styles.thesis}>{thesis}</p> : null}
          {legs.length > 0 ? (
            <ul className={styles.legs} aria-label="Legs">
              {legs.map((leg) => (
                <li key={leg}>{leg}</li>
              ))}
            </ul>
          ) : null}
          {children}
          <ul className={styles.hints}>
            {metrics.map(({ label, hint }) => (hint ? <li key={label}>{`${label}: ${hint}`}</li> : null))}
          </ul>
          <p className={styles.note}>Rent reaches active liquidity only: keep your range around the current price.</p>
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
        </div>
      )}
    </article>
  );
}

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Difficulty } from '../atoms/Difficulty';
import { MoneyFlow } from '../molecules/MoneyFlow';
import type { StatTileProps } from '../molecules/StatTile';
import styles from './EarnPool.module.css';
import { Arrow, ws } from './Workspace';

export const POOL_TABS = ['Add', 'Remove'] as const;
export type PoolTab = (typeof POOL_TABS)[number];

export type EarnPoolProps = {
  symbol: string;
  name: string | null;
  thesis: string | null;
  href: string;
  seated: boolean;
  metrics: readonly StatTileProps[];
  legs: readonly string[];
  details: readonly { label: string; value: string }[];
  tab: PoolTab | null;
  onTab: (tab: PoolTab | null) => void;
  children?: ReactNode;
};

const FACT_LABEL: Record<string, string> = { 'Fee now': 'Swap fee' };
const feeOnly = (label: string, value: string) => (label === 'Fee now' ? (value.split(' · ').pop() ?? value) : value);

export function EarnPool({ symbol, name, thesis, href, seated, metrics, legs, details, tab, onTab, children }: EarnPoolProps) {
  const facts = metrics.filter(({ label }) => label !== 'Seat');
  const toggle = (next: PoolTab) => onTab(next === tab ? null : next);
  return (
    <article className={ws.row} aria-label={`${symbol} pool`}>
      <div className={ws.rowTop}>
        <h3>
          {symbol} / USDG
        </h3>
        <span className={ws.pill}>{seated ? 'Active seat' : 'No active seat'}</span>
      </div>
      <dl className={ws.facts}>
        <div>
          <dt>LP income now</dt>
          <dd>{seated ? 'Rent' : 'Swap fees'}</dd>
        </div>
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{FACT_LABEL[label] ?? label}</dt>
            <dd>{feeOnly(label, value)}</dd>
          </div>
        ))}
      </dl>
      <div className={ws.rowAction} role="group" aria-label={`${symbol} liquidity`}>
        {POOL_TABS.map((key) => (
          <button key={key} type="button" className={ws.button} onClick={() => toggle(key)} aria-pressed={tab === key}>
            {`${key} liquidity`}
          </button>
        ))}
        <Link className={`${ws.textButton} ${ws.push}`} href={href}>
          View market <Arrow />
        </Link>
      </div>
      {tab === null ? null : (
        <div className={ws.panel}>
          <Difficulty action="lp" />
          {name ? <p className={styles.thesis}>{name}</p> : null}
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

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { StatTileProps } from '../../../molecules/StatTile/StatTile';
import { Arrow, ws } from '../../shared/Workspace/Workspace';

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
  hasPositions?: boolean;
  liquidityValue?: string;
};

const FACT_LABEL: Record<string, string> = { 'Fee now': 'Swap fee' };
const feeOnly = (label: string, value: string) => (label === 'Fee now' ? (value.split(' · ').pop() ?? value) : value);

export function EarnPool({ symbol, href, seated, metrics, tab, onTab, children, hasPositions = false, liquidityValue }: EarnPoolProps) {
  const facts = metrics.filter(({ label }) => label === 'Fee now');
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
        <div><dt>Your liquidity</dt><dd>{liquidityValue ?? (hasPositions ? 'Position held' : '—')}</dd></div>
      </dl>
      <div className={ws.rowAction} role="group" aria-label={`${symbol} liquidity`}>
        {POOL_TABS.filter((key) => key === 'Add' || hasPositions).map((key) => (
          <button key={key} type="button" className={ws.button} onClick={() => toggle(key)} aria-pressed={tab === key}>
            {key === 'Add' ? 'Add liquidity' : 'Withdraw'}
          </button>
        ))}
        <Link className={`${ws.textButton} ${ws.push}`} href={href}>
          View market <Arrow />
        </Link>
      </div>
      {tab === null ? null : children}
    </article>
  );
}

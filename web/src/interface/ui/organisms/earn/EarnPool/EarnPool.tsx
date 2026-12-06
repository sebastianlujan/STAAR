import Link from 'next/link';
import type { ReactNode } from 'react';
import type { StatTileProps } from '../../../molecules/StatTile';
import { Arrow, ws } from '../../shared/Workspace/Workspace';

export type PoolTab = 'Add' | 'Remove';

export type EarnPoolProps = {
  symbol: string;
  href: string;
  seated: boolean;
  metrics: readonly StatTileProps[];
  onTab: (tab: PoolTab) => void;
  children?: ReactNode;
};

const FACT_LABEL: Record<string, string> = { 'Fee now': 'Swap fee' };
const feeOnly = (label: string, value: string) => (label === 'Fee now' ? (value.split(' · ').pop() ?? value) : value);

// one pool row; Add liquidity and Withdraw open the liquidity dialog passed as children
export function EarnPool({ symbol, href, seated, metrics, onTab, children }: EarnPoolProps) {
  const facts = metrics.filter(({ label }) => label !== 'Seat');
  return (
    <article className={ws.row} aria-label={`${symbol} pool`}>
      <div className={ws.rowTop}>
        <h3>{symbol} / USDG</h3>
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
        <button type="button" className={ws.button} onClick={() => onTab('Add')}>
          Add liquidity
        </button>
        <button type="button" className={ws.textButton} onClick={() => onTab('Remove')}>
          Withdraw
        </button>
        <Link className={`${ws.textButton} ${ws.push}`} href={href}>
          View market <Arrow />
        </Link>
      </div>
      {children}
    </article>
  );
}

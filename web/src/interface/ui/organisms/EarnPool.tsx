import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '../atoms/Badge';
import { AprBar, type AprSegment } from '../molecules/AprBar';
import { StatTile } from '../molecules/StatTile';
import styles from './EarnPool.module.css';

export type EarnPoolProps = {
  symbol: string;
  name: string | null;
  href: string;
  tvl: string;
  lpFee: string;
  seated: boolean;
  apr: { total: string; segments: readonly AprSegment[]; basis: string };
  rentPaid: string | null;
  children?: ReactNode;
};

export function EarnPool({ symbol, name, href, tvl, lpFee, seated, apr, rentPaid, children }: EarnPoolProps) {
  return (
    <article className={styles.pool} aria-label={`${symbol} pool`}>
      <header className={styles.head}>
        <h2>
          <Link href={href}>{symbol}</Link> / USDG {name ? <span className={styles.name}>{name}</span> : null}
        </h2>
        <Badge tone="accent">Exits never freeze</Badge>
        <Badge tone={seated ? 'up' : 'neutral'}>{seated ? 'Seated: LPs earn rent' : 'Unseated: LPs earn swap fees'}</Badge>
      </header>
      <div className={styles.stats}>
        <StatTile label="TVL" value={tvl} />
        <StatTile label="LP fee now" value={lpFee} hint={seated ? 'The seat holder earns the grade fee' : undefined} />
        <StatTile label="Rent paid to LPs" value={rentPaid ?? 'None while unseated'} hint={rentPaid ? 'Streams with every swap and liquidity change' : undefined} />
      </div>
      <section className={styles.apr} aria-label="APR estimate">
        <p className={styles.aprHead}>
          <span>APR</span>
          <b>{apr.total}</b>
          <em>estimate</em>
        </p>
        <AprBar segments={apr.segments} />
        <p className={styles.note}>{apr.basis}</p>
      </section>
      <p className={styles.note}>Rent reaches active liquidity only: keep your range around the current price.</p>
      {children}
    </article>
  );
}

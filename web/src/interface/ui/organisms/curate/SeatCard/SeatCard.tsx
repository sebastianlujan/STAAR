import type { ReactNode } from 'react';
import { Badge } from '../../../atoms/Badge/Badge';
import { Difficulty } from '../../../atoms/Difficulty/Difficulty';
import { Button } from '../../../atoms/Button/Button';
import { StatTile } from '../../../molecules/StatTile/StatTile';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import styles from './SeatCard.module.css';

export type SeatAction = { label: string; onClick: () => void };
export type SeatCardProps = {
  symbol: string;
  name: string | null;
  phase: 'idle' | 'open' | 'ended' | 'term';
  holder: string | null;
  term: { remaining: string; length: string } | null;
  feeRights: string;
  auction: { status: string; timeLeft: string | null; highBid: string; rule: string };
  floor: string;
  floorNote: string;
  claims: readonly SeatAction[];
  refund: SeatAction | null;
  settle: SeatAction | null;
  busy: boolean;
  status: TxStatusProps | null;
  children?: ReactNode;
};

export function SeatCard({ symbol, name, phase, holder, term, feeRights, auction, floor, floorNote, claims, refund, settle, busy, status, children }: SeatCardProps) {
  const actions = [...claims, ...(refund ? [refund] : []), ...(settle ? [settle] : [])];
  return (
    <article className={styles.card} aria-label={`${symbol} fee-rights seat`}>
      <header className={styles.head}>
        <h2>
          {symbol} seat {name ? <span className={styles.name}>{name}</span> : null}
        </h2>
        <Difficulty action="seat" />
        <Badge tone={phase === 'term' ? 'up' : 'neutral'}>{phase === 'term' ? 'Seated' : 'Open seat'}</Badge>
      </header>
      <p className={styles.note}>{feeRights}</p>
      <div className={styles.stats}>
        <StatTile label="Holder" value={holder ?? 'Nobody'} hint={term ? `Term of ${term.length}` : undefined} />
        <StatTile label="Term time left" value={term?.remaining ?? 'n/a'} />
        <StatTile label="High bid" value={auction.highBid} hint={auction.timeLeft ? `${auction.timeLeft} left` : undefined} />
        <StatTile label="Floor" value={floor} hint={floorNote} />
      </div>
      <section aria-label="Auction">
        <h3>{auction.status}</h3>
        <p className={styles.note}>{auction.rule}</p>
      </section>
      {actions.length > 0 ? (
        <div className={styles.actions}>
          {actions.map(({ label, onClick }) => (
            <Button key={label} variant="ghost" disabled={busy} onClick={onClick}>
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      {status ? <TxStatus {...status} /> : null}
      {children}
    </article>
  );
}

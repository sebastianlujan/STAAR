import type { GradeView } from '../../../domain/grade';
import { Badge } from '../atoms/Badge';
import { GradeBadge } from '../atoms/GradeBadge';
import { Odometer } from '../atoms/Odometer';
import { StatusPill, type StatusState } from '../atoms/StatusPill';
import { AgoText } from '../molecules/AgoText';
import { CollagePlate } from '../molecules/CollagePlate';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../molecules/PendingUpgradeNote';
import styles from './BasketHeader.module.css';

export type BasketHeaderProps = {
  symbol: string;
  about: { name: string; thesis: string } | null;
  nav: string;
  change: string;
  changeLabel: string;
  direction: 'up' | 'down' | 'flat';
  state: StatusState;
  grade: GradeView;
  ageSeconds: number | null;
  marketOpen: boolean;
  pending: PendingUpgradeNoteProps | null;
};

export function BasketHeader({ symbol, about, nav, change, changeLabel, direction, state, grade, ageSeconds, marketOpen, pending }: BasketHeaderProps) {
  return (
    <header className={styles.header}>
      <CollagePlate symbol={symbol} name={about?.name ?? symbol} priority />
      <div className={styles.title}>
        <h1>{symbol}</h1>
        <GradeBadge grade={grade} />
        <StatusPill state={state} />
        {marketOpen ? null : <Badge>Market closed</Badge>}
      </div>
      {about ? (
        <p className={styles.about}>
          <strong>{about.name}.</strong> {about.thesis}
        </p>
      ) : null}
      <div className={styles.nav} role="img" aria-label={`Basket value ${nav}`}>
        <Odometer value={nav} direction={direction} />
      </div>
      <p className={styles.meta}>
        <span className={styles.change} data-direction={direction}>
          {change}
        </span>
        <span>{changeLabel}</span>
        {ageSeconds === null ? null : <AgoText seconds={ageSeconds} />}
      </p>
      {pending ? <PendingUpgradeNote {...pending} /> : null}
    </header>
  );
}

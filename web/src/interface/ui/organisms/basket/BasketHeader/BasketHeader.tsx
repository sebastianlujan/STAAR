import type { GradeView } from '../../../../../domain/grade';
import { Badge } from '../../../atoms/Badge/Badge';
import { GradeBadge } from '../../../atoms/GradeBadge/GradeBadge';
import { Odometer } from '../../../atoms/Odometer/Odometer';
import { StatusPill, type StatusState } from '../../../atoms/StatusPill/StatusPill';
import { AgoText } from '../../../molecules/AgoText/AgoText';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../../../molecules/PendingUpgradeNote/PendingUpgradeNote';
import styles from './BasketHeader.module.css';

export type BasketHeaderProps = {
  symbol: string;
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

export function BasketHeader({ symbol, nav, change, changeLabel, direction, state, grade, ageSeconds, marketOpen, pending }: BasketHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.title}>
        <h1>{symbol}</h1>
        <GradeBadge grade={grade} />
        <StatusPill state={state} />
        {marketOpen ? null : <Badge>Market closed</Badge>}
      </div>
      <div className={styles.nav} role="img" aria-label={`NAV ${nav}`}>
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

'use client';

import type { GradeView } from '../../../../../domain/grade';
import { Help } from '../../../atoms/Help/Help';
import { type StatusState } from '../../../atoms/StatusPill/StatusPill';
import { plateOf } from '../../../molecules/CollagePlate/CollagePlate';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../../../molecules/PendingUpgradeNote/PendingUpgradeNote';
import styles from './BasketHeader.module.css';

export type BasketHeaderProps = {
  symbol: string;
  about: { name: string; thesis: string } | null;
  constituents?: string | null;
  nav: string;
  change: string;
  changeLabel: string;
  direction: 'up' | 'down' | 'flat';
  state: StatusState;
  grade: GradeView;
  fee: string;
  swapsOpen: boolean;
  ageSeconds: number | null;
  marketOpen: boolean;
  pending: PendingUpgradeNoteProps | null;
};

export function BasketHeader(props: BasketHeaderProps) {
  const { symbol, about, constituents, nav, change, changeLabel, direction, state, grade, fee, swapsOpen, ageSeconds, marketOpen, pending } = props;
  return (
    <header className={styles.banner}>
      <div className={styles.art} style={{ backgroundImage: `url(${plateOf(symbol)})` }} aria-hidden="true" />
      <div className={styles.content}>
        <div className={styles.title}>
          <h1>{about?.name ?? symbol}</h1>
          <span className={styles.ticker}>{symbol}</span>
        </div>
        {constituents || about ? <p className={styles.constituents}>{constituents || about?.thesis}</p> : null}
        <dl className={styles.metrics}>
          <div className={styles.value}>
            <dt>
              Value / share
            </dt>
            <dd>
              <span role="img" data-direction={direction} aria-label={`Value per share ${nav}`}>
                {nav}
              </span>
            </dd>
          </div>
          <div>
            <dt>
              Risk grade <Help topic="grade" />
            </dt>
            <dd className={styles.grade}>{grade.kind === 'graded' ? grade.letter : 'Not graded'}</dd>
          </div>
          <div>
            <dt>Swap fee</dt>
            <dd>{fee}</dd>
          </div>
        </dl>
        <p className={styles.meta}>
          <span className={styles.status} data-open={swapsOpen}>
            <span className={styles.dot} aria-hidden="true" />
            {swapsOpen ? 'Swaps available' : 'Swaps paused'}
          </span>
        </p>
        {pending ? <PendingUpgradeNote {...pending} /> : null}
      </div>
    </header>
  );
}

'use client';

import { useId, useState } from 'react';
import type { GradeView } from '../../../domain/grade';
import { Badge } from '../atoms/Badge';
import { Icon } from '../atoms/Icon';
import { Odometer } from '../atoms/Odometer';
import { StatusPill, type StatusState } from '../atoms/StatusPill';
import { AgoText } from '../molecules/AgoText';
import { plateOf } from '../molecules/CollagePlate';
import { PendingUpgradeNote, type PendingUpgradeNoteProps } from '../molecules/PendingUpgradeNote';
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

const GRADE_ABOUT =
  'The risk grade runs from A (calmer) to D (more volatile) and comes from how much the stocks inside move. It sets the swap fee: a riskier basket pays a higher fee to liquidity providers. It describes risk, not future returns.';

export function BasketHeader(props: BasketHeaderProps) {
  const { symbol, about, constituents, nav, change, changeLabel, direction, state, grade, fee, swapsOpen, ageSeconds, marketOpen, pending } = props;
  const [gradeOpen, setGradeOpen] = useState(false);
  const gradeId = useId();
  return (
    <header className={styles.banner}>
      <img className={styles.art} src={plateOf(symbol)} alt="" aria-hidden="true" width={1200} height={675} loading="eager" fetchPriority="high" decoding="async" />
      <div className={styles.content}>
        <div className={styles.title}>
          <h1>{about?.name ?? symbol}</h1>
          <span className={styles.ticker}>{symbol}</span>
        </div>
        {constituents || about ? <p className={styles.constituents}>{constituents || about?.thesis}</p> : null}
        <dl className={styles.metrics}>
          <div className={styles.value}>
            <dt>Value / share</dt>
            <dd>
              <span role="img" aria-label={`Value per share ${nav}`}>
                <Odometer value={nav} direction={direction} />
              </span>
            </dd>
          </div>
          <div>
            <dt>
              Risk grade
              <button
                type="button"
                className={styles.info}
                aria-label="What the risk grade means"
                aria-expanded={gradeOpen}
                aria-controls={gradeId}
                onClick={() => setGradeOpen(!gradeOpen)}
              >
                <Icon name="info" size={14} />
              </button>
            </dt>
            <dd className={styles.grade}>{grade.kind === 'graded' ? grade.letter : 'Not graded'}</dd>
          </div>
          <div>
            <dt>Swap fee</dt>
            <dd>{fee}</dd>
          </div>
        </dl>
        <p id={gradeId} className={styles.explain} hidden={!gradeOpen}>
          {GRADE_ABOUT}
        </p>
        <p className={styles.meta}>
          <span className={styles.status} data-open={swapsOpen}>
            <span className={styles.dot} aria-hidden="true" />
            {swapsOpen ? 'Swaps available' : 'Swaps paused'}
          </span>
          <StatusPill state={state} />
          {marketOpen ? null : <Badge>Market closed</Badge>}
          <span className={styles.change} data-direction={direction}>
            {change}
          </span>
          <span>{changeLabel}</span>
          {ageSeconds === null ? null : <AgoText seconds={ageSeconds} />}
        </p>
        {pending ? <PendingUpgradeNote {...pending} /> : null}
      </div>
    </header>
  );
}

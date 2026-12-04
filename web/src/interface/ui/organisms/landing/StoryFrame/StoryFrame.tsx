import type { GradeView } from '../../../../../domain/grade';
import type { Letter } from '../../../../../domain/types';
import { GradeRing } from '../../../atoms/GradeRing/GradeRing';
import { Badge } from '../../../atoms/Badge/Badge';
import { FeeExplainer } from '../../../molecules/FeeExplainer/FeeExplainer';
import { FreezeBanner } from '../../../molecules/FreezeBanner/FreezeBanner';
import { PendingUpgradeNote } from '../../../molecules/PendingUpgradeNote/PendingUpgradeNote';
import { StatTile } from '../../../molecules/StatTile/StatTile';
import styles from './StoryFrame.module.css';

export type StoryFrameProps = {
  vol?: string;
  grade?: GradeView;
  fee?: string;
  pending?: { letter: Letter; percent: string; remaining: string };
  freeze?: { state: 'freezing' | 'frozen' | 'cleared' | 'live'; reason?: string };
};

const FREEZE_NOTE = { freezing: 'Prices are late. The next refresh pauses swaps.', cleared: 'Resolved. A refresh reopens swaps.', live: 'Swaps are open.' } as const;

export function StoryFrame({ vol, grade, fee, pending, freeze }: StoryFrameProps) {
  return (
    <div className={styles.frame}>
      <div className={styles.row}>
        {vol ? <StatTile label="Volatility" value={vol} /> : null}
        {grade ? <GradeRing grade={grade} /> : null}
        {fee ? (
          <div className={styles.fee}>
            <span className={styles.caption}>Grade fee</span>
            <Badge tone="accent">{fee}</Badge>
          </div>
        ) : null}
      </div>
      {fee && grade?.kind === 'graded' ? <FeeExplainer percent={fee} letter={grade.letter} /> : null}
      {pending ? <PendingUpgradeNote {...pending} /> : null}
      {freeze?.state === 'frozen' ? <FreezeBanner reason={freeze.reason} /> : freeze ? <p className={styles.note}>{FREEZE_NOTE[freeze.state]}</p> : null}
    </div>
  );
}

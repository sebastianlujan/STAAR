import type { FeeReason } from '../../../../../domain/explain';
import type { GradeView } from '../../../../../domain/grade';
import { GradeBadge } from '../../../atoms/GradeBadge/GradeBadge';
import { GradeRing } from '../../../atoms/GradeRing/GradeRing';
import styles from './RiskGradeCard.module.css';

export type RiskGradeCardProps = { grade: GradeView; reason: FeeReason | null; samples: number };

export function RiskGradeCard({ grade, reason, samples }: RiskGradeCardProps) {
  return (
    <section className={styles.card} aria-labelledby="risk-grade">
      <GradeRing grade={grade} size={80} />
      <div className={styles.body}>
        <h2 id="risk-grade">
          Risk grade <GradeBadge grade={grade} />
        </h2>
        <dl className={styles.facts}>
          {reason === null ? null : (
            <>
              <div><dt>Vol</dt><dd>{(reason.vol * 100).toFixed(1)}%</dd></div>
              <div><dt>Beta</dt><dd>{reason.beta.toFixed(2)}</dd></div>
            </>
          )}
          <div><dt>Samples</dt><dd>{samples}</dd></div>
        </dl>
        {reason === null ? <p className={styles.note}>Not enough price history yet to explain the grade.</p> : null}
      </div>
    </section>
  );
}

import type { GradeView } from '../../../../domain/grade';
import styles from './GradeBadge.module.css';

export function GradeBadge({ grade }: { grade: GradeView }) {
  return grade.kind === 'graded' ? (
    <span className={styles.badge} data-band={grade.letter[0]}>
      {grade.letter}
    </span>
  ) : (
    <span className={styles.badge} data-band="none">
      Not graded
    </span>
  );
}

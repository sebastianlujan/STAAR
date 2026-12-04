import type { GradeView } from '../../../../domain/grade';
import styles from './GradeRing.module.css';

const BANDS = ['A', 'B', 'C', 'D'] as const;
const RADIUS = 42;
const ARC = (2 * Math.PI * RADIUS) / BANDS.length;

export function GradeRing({ grade, size = 96 }: { grade: GradeView; size?: number }) {
  const active = grade.kind === 'graded' ? grade.letter[0] : null;
  return (
    <span className={styles.ring} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {BANDS.map((band, i) => (
          <circle
            key={band}
            className={styles.segment}
            data-band={band}
            data-active={band === active}
            cx="50"
            cy="50"
            r={RADIUS}
            strokeDasharray={`${ARC - 4} ${ARC * (BANDS.length - 1) + 4}`}
            strokeDashoffset={-i * ARC}
          />
        ))}
      </svg>
      <span className={styles.letter}>{grade.kind === 'graded' ? grade.letter : '-'}</span>
    </span>
  );
}

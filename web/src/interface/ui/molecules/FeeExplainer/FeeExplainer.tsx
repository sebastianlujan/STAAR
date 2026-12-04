import type { Letter } from '../../../../domain/types';
import styles from './FeeExplainer.module.css';

export function FeeExplainer({ percent, letter }: { percent: string; letter: Letter }) {
  return (
    <p className={styles.explainer}>
      Why {percent}? This basket moves like a {letter}.
    </p>
  );
}

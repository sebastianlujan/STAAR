import styles from './Difficulty.module.css';

export type DifficultyAction = 'trade' | 'inKind' | 'lp' | 'seat';

const LEVELS = { trade: 1, inKind: 2, lp: 3, seat: 3 } as const;
const LABELS = ['Easy', 'Advanced', 'Expert'] as const;

export const difficultyOf = (action: DifficultyAction) => ({ level: LEVELS[action], label: LABELS[LEVELS[action] - 1] });

export function Difficulty({ action }: { action: DifficultyAction }) {
  const { level, label } = difficultyOf(action);
  return (
    <span className={styles.difficulty} data-level={level}>
      <span className={styles.dots} aria-hidden>
        {LABELS.map((name, index) => (
          <i key={name} data-on={index < level} />
        ))}
      </span>
      <span className={styles.hidden}>Difficulty: </span>
      {label}
    </span>
  );
}

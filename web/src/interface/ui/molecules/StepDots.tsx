import styles from './StepDots.module.css';

export type StepDotsProps = { count: number; active: number; onSelect: (step: number) => void };

export function StepDots({ count, active, onSelect }: StepDotsProps) {
  return (
    <nav className={styles.dots} aria-label="Steps">
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" className={styles.dot} aria-label={`Step ${i + 1} of ${count}`} aria-current={i === active ? 'step' : undefined} onClick={() => onSelect(i)} />
      ))}
    </nav>
  );
}

import styles from './Odometer.module.css';

export type OdometerProps = { value: string; direction?: 'up' | 'down' | 'flat' };

export function Odometer({ value, direction = 'flat' }: OdometerProps) {
  const chars = [...value];
  return (
    <span className={styles.odometer} data-direction={direction}>
      {chars.map((char, i) => (
        <span key={`${chars.length - i}-${char}`} className={styles.char}>
          {char}
        </span>
      ))}
    </span>
  );
}

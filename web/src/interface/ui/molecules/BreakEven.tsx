import styles from './BreakEven.module.css';

export type BreakEvenProps = {
  rent: string;
  rate: string;
  breakEven: string;
  percent: number;
  volume: string;
  pnl: { text: string; tone: 'up' | 'down' };
  onVolume: (percent: number) => void;
};

export function BreakEven({ rent, rate, breakEven, percent, volume, pnl, onVolume }: BreakEvenProps) {
  return (
    <section className={styles.box} aria-label="Break-even">
      <h3>Break-even</h3>
      <p className={styles.note}>
        With the whole grade fee ({rate}) as income, the seat pays for its rent of {rent} at <b>{breakEven}</b> of swap volume.
      </p>
      <label className={styles.slider}>
        <span>Daily volume: {volume}</span>
        <input type="range" min={0} max={300} step={5} value={percent} onChange={(event) => onVolume(Number(event.target.value))} />
      </label>
      <p className={styles.pnl} data-tone={pnl.tone}>
        Profit and loss <b>{pnl.text}</b>
      </p>
    </section>
  );
}

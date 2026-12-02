import styles from './TickerOrb.module.css';

export type TickerOrbProps = { symbol: string; logo?: string; size?: number };

export function TickerOrb({ symbol, logo, size = 40 }: TickerOrbProps) {
  return (
    <span className={styles.orb} role="img" aria-label={symbol} style={{ width: size, height: size }}>
      {logo ? <img className={styles.logo} src={logo} alt="" width={size / 2} height={size / 2} /> : <span className={styles.monogram}>{symbol.slice(0, 2)}</span>}
    </span>
  );
}

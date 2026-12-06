import logos from './tickerLogos.json';
import styles from './TickerOrb.module.css';

export type TickerOrbProps = { symbol: string; logo?: string; size?: number };

// tickers with a file in public/logos/, written by scripts/sync-logos.mjs
const LOGOS = new Set<string>(logos);

// tokens whose first letters say nothing; the rest show their first two letters
const MONOGRAMS: Record<string, string> = { USDG: '$' };

export const logoOf = (symbol: string): string | undefined => (LOGOS.has(symbol) ? `/logos/${symbol}.png` : undefined);

export function TickerOrb({ symbol, logo = logoOf(symbol), size = 40 }: TickerOrbProps) {
  return (
    <span className={styles.orb} role="img" aria-label={symbol} style={{ width: size, height: size }}>
      {logo ? <img className={styles.logo} src={logo} alt="" width={size} height={size} /> : <span className={styles.monogram}>{MONOGRAMS[symbol] ?? symbol.slice(0, 2)}</span>}
    </span>
  );
}

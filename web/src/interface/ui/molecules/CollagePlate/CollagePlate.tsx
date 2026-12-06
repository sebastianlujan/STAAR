import styles from './CollagePlate.module.css';

const PLATES = ['tech', 'mega', 'chips', 'defn', 'hbeta'] as const;

// semantic art choices, not risk claims: BALLAST borrows the defensive plate, MOONSHOT the high-beta one
const ALIASES: Record<string, (typeof PLATES)[number]> = { ballast: 'defn', moonshot: 'hbeta' };

const keyOf = (symbol: string) => ALIASES[symbol.toLowerCase()] ?? PLATES.find((plate) => plate === symbol.toLowerCase());

export const plateOf = (symbol: string): string => `/art/baskets/${keyOf(symbol) ?? 'generic'}.webp`;

const plateNoOf = (symbol: string): string => {
  const key = keyOf(symbol);
  return String(key ? PLATES.indexOf(key) + 1 : 0).padStart(2, '0');
};

export type CollagePlateProps = { symbol: string; name: string; priority?: boolean };

export function CollagePlate({ symbol, name, priority = false }: CollagePlateProps) {
  return (
    <figure className={styles.plate}>
      <img
        className={styles.art}
        src={plateOf(symbol)}
        alt=""
        aria-hidden="true"
        width={1200}
        height={675}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
      />
      <figcaption className={styles.caption}>
        <span className={styles.stamp}>
          PLATE No. {plateNoOf(symbol)} · {symbol.toUpperCase()}
        </span>
        <span className={styles.name}>{name}</span>
      </figcaption>
    </figure>
  );
}

import Link from 'next/link';
import { calibratedFeeSchedule, feeOf, feeText } from '../../../domain/fee';
import { GradeBadge } from '../atoms/GradeBadge';
import { ComingSoon } from '../atoms/ComingSoon';
import { Label } from '../atoms/Label';
import type { ShelfBasket } from '../../containers/shelfBaskets';
import { Plate } from './Plate';
import styles from './BasketShelf.module.css';

const ILLUSTRATIVE = [
  { symbol: 'DEFN', notch: 1, letter: 'A' },
  { symbol: 'HBETA', notch: 10, letter: 'D' },
] as const;

export function BasketShelf({ baskets }: { baskets: readonly ShelfBasket[] | null }) {
  return (
    <Plate index={6} numeral="VI" title="The shelf.">
      <p>Each basket is its own token and its own pool. The baskets on the connected fork are live; the others show the range of grades and are not built yet.</p>
      <ul className={styles.list}>
        {baskets?.map((basket) => (
          <li key={basket.vault} className={styles.row}>
            <span className={styles.symbol}>{basket.name}</span>
            <span className={styles.meta}>Live on the fork</span>
            <Link className={styles.link} href={`/app/b/${basket.vault}`}>
              Buy and sell
            </Link>
          </li>
        ))}
        {ILLUSTRATIVE.filter(({ symbol }) => !baskets?.some((basket) => basket.symbol === symbol)).map(({ symbol, notch, letter }) => (
          <li key={symbol} className={styles.row}>
            <span className={styles.symbol}>{symbol}</span>
            <span className={styles.meta}>
              <GradeBadge grade={{ kind: 'graded', notch, letter }} /> grade fee {feeText(feeOf(calibratedFeeSchedule, notch))}
            </span>
            <span className={styles.tags}>
              <Label kind="Illustrative" /> <ComingSoon capability="comingSoon" />
            </span>
          </li>
        ))}
      </ul>
      {baskets?.length === 0 ? <p className={styles.note}>Connect to the fork to see its live baskets here.</p> : null}
    </Plate>
  );
}

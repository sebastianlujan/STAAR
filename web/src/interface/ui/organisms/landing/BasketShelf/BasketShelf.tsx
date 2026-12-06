import Link from 'next/link';
import { Label } from '../../../atoms/Label/Label';
import type { ShelfBasket } from '../../../../containers/landing/shelfBaskets';
import { Plate } from '../Plate/Plate';
import styles from './BasketShelf.module.css';

export function BasketShelf({ baskets, demo }: { baskets: readonly ShelfBasket[] | null; demo: boolean }) {
  return (
    <Plate index={6} numeral="VI" title="The shelf.">
      <p>Each basket is its own token and its own pool, and each gets its own grade.</p>
      {demo ? (
        <p className={styles.note}>
          <Label kind="DEMO DATA" /> No fork is connected, so these are the demo baskets.
        </p>
      ) : null}
      <ul className={styles.list}>
        {baskets?.map((basket) => (
          <li key={basket.key} className={styles.row}>
            <span className={styles.symbol}>{basket.name}</span>
            <span className={styles.meta}>{basket.thesis ?? 'Live on the fork'}</span>
            <Link className={styles.link} href={basket.href}>
              {demo ? 'Open the demo' : 'Buy and sell'}
            </Link>
          </li>
        ))}
      </ul>
    </Plate>
  );
}

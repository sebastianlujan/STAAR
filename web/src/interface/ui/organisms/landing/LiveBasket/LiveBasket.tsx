import Link from 'next/link';
import { HeroCard, type HeroCardProps } from '../HeroCard/HeroCard';
import styles from './LiveBasket.module.css';

export function LiveBasket({ card, vault }: { card: HeroCardProps | null; vault: string }) {
  if (card === null) return null;
  return (
    <section id="baskets" className={styles.panel} aria-labelledby="baskets-title">
      <h2 id="baskets-title" className={styles.title}>
        Live basket
      </h2>
      <p className={styles.sub}>One basket, graded and priced the way the app shows it.</p>
      <HeroCard {...card} />
      <div className={styles.actions}>
        <Link className={styles.primary} href={`/app/b/${vault}`}>
          Buy
        </Link>
        <Link className={styles.ghost} href={`/app/b/${vault}`}>
          Sell
        </Link>
        <Link className={styles.more} href="/app">
          All baskets
        </Link>
      </div>
    </section>
  );
}

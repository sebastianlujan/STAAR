import { HeroCard, type HeroCardProps } from './HeroCard';
import styles from './Observatory.module.css';

export function Observatory({ card }: { card: HeroCardProps | null }) {
  if (card === null) return null;
  return (
    <section id="observatory" className={styles.panel} aria-labelledby="observatory-title">
      <h2 id="observatory-title" className={styles.title}>
        Observatory
      </h2>
      <p className={styles.sub}>One basket, graded and priced the way the app shows it.</p>
      <HeroCard {...card} />
    </section>
  );
}

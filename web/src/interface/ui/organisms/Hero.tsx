import { HeroCard, type HeroCardProps } from './HeroCard';
import styles from './Hero.module.css';

export function Hero({ card }: { card: HeroCardProps | null }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.copy}>
        <h1 id="hero-title" className={styles.title}>
          Risk, in perspective. Fees, by design.
        </h1>
        <p className={styles.lede}>
          <strong>Basket apps sell the story. STARR prices the risk.</strong> Each tokenized-stock basket gets a grade from A to D by how much it moves, and every swap pays one grade fee set by that grade. A worse grade applies at once; a better one takes 5 days.
        </p>
        <div className={styles.actions}>
          <a className={styles.primary} href="/app">
            Open the app
          </a>
          <a className={styles.ghost} href="#plate-1">
            How the grade works
          </a>
        </div>
        <p className={styles.note}>Runs on a test fork. Every figure is read from the chain or labelled.</p>
      </div>
      {card ? <HeroCard {...card} /> : null}
    </section>
  );
}

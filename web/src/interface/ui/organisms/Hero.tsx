import styles from './Hero.module.css';

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <picture className={styles.art} aria-hidden="true">
        <source media="(min-width: 48rem)" srcSet="/art/hero-observatory.webp" />
        <img src="/art/hero-observatory-mobile.webp" alt="" fetchPriority="low" decoding="async" />
      </picture>
      <div className={styles.scrim} aria-hidden="true" />
      <div className={styles.copy}>
        <p className={styles.eyebrow}>Risk-priced liquidity</p>
        <h1 id="hero-title" className={styles.title}>
          Risk, in perspective. <span className={styles.accent}>Fees, by design.</span>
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
        <p className={styles.note}>Built for Robinhood Chain · Fork-tested research prototype</p>
      </div>
    </section>
  );
}

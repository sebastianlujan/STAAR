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
        <p className={styles.eyebrow}>A Uniswap v4 basket protocol · Robinhood Chain</p>
        <h1 id="hero-title" className={styles.title}>
          Buy and sell stock baskets. <span className={styles.accent}>Priced by their risk.</span>
        </h1>
        <p className={styles.lede}>
          <strong>Basket apps sell the story. STARR prices the risk.</strong> Each basket is a token backed by tokenized stocks. One onchain grade sets its swap fee and the rent its curator pays LPs.
        </p>
        <div className={styles.actions}>
          <a className={styles.primary} href="/app">
            Trade baskets
          </a>
          <a className={styles.ghost} href="#plate-1">
            How the protocol works
          </a>
        </div>
        <p className={styles.note}>Built for Robinhood Chain · Fork-tested research prototype</p>
      </div>
    </section>
  );
}

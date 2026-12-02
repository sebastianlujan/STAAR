import { HeroBackdrop } from './HeroBackdrop';
import { HeroIndexLine } from './HeroIndexLine';
import styles from './Hero.module.css';

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <HeroBackdrop />
      <div className={styles.copy}>
        <h1 id="hero-title" className={styles.title}>
          A basket that grades its own risk.
        </h1>
        <p className={styles.lede}>
          STARR grades each tokenized-stock basket from A to D by how much it moves. Every swap pays one grade fee, set by that grade. A worse grade applies at once; a better one takes 5 days.
        </p>
        <HeroIndexLine />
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
    </section>
  );
}

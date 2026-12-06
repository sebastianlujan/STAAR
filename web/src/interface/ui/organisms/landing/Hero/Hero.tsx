import s from '../Landing/Landing.module.css';

export function Hero() {
  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <div className={s.heroArt} data-depth=".16" aria-hidden="true" />
      <div className={s.wrap}>
        <div className={s.heroCopy}>
          <h1 id="hero-title">
            <span className={s.heroPromise}>
              Buy and sell
              <br />
              stock baskets.
            </span>
          </h1>
          <p className={s.heroAccent}>Fees that reflect risk.</p>
          <p className={s.heroDescription}>Onchain infrastructure for equity baskets. Create transparent portfolios, trade with risk-based fees, and provide liquidity.</p>
          <div className={s.heroActions}>
            <a className={s.button} href="/app">
              Open app
            </a>
            <a className={s.textLink} href="#frontier">
              Explore the frontier
            </a>
          </div>
          <div className={s.heroStage}>Research prototype · Example data · Unaudited</div>
        </div>
      </div>
      <a className={s.scrollCue} href="#perspective">
        <span aria-hidden="true" />A different perspective ↓
      </a>
    </section>
  );
}

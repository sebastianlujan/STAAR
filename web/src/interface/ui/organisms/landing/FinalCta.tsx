import Link from 'next/link';
import styles from './FinalCta.module.css';

const PROOF = [
  { term: 'Grade fee', detail: '0.01% to 0.15% by grade. Calibrated (LVR study).' },
  { term: 'Seat rent floor', detail: '10 to 150 USDG a day by grade.' },
  { term: 'LP exits', detail: 'Always open, even while the pool is frozen.' },
] as const;

export function FinalCta() {
  return (
    <section className={styles.cta} aria-labelledby="final-cta-title">
      <h2 id="final-cta-title" className={styles.title}>
        Trade a basket priced by its risk.
      </h2>
      <dl className={styles.proof}>
        {PROOF.map(({ term, detail }) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
      <Link className={styles.primary} href="/app">
        Trade baskets
      </Link>
    </section>
  );
}

import Link from 'next/link';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.brand}>
        <Link className={styles.wordmark} href="/" aria-label="Starr home">
          Starr
        </Link>
        <p className={styles.tagline}>Stack on ARRs. A new perspective on liquidity.</p>
      </div>
      <p>Uniswap is a trademark of its owner. STARR is an independent project and is not affiliated with or endorsed by Uniswap Labs.</p>
      <p>Not investment advice.</p>
      <p>Figures are read from the chain or labelled DEMO DATA, Illustrative or Placeholder. Fees are not final. Nothing here is audited or live on mainnet.</p>
    </footer>
  );
}

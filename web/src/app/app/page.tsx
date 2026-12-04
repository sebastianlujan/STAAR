import { MarketsContainer } from '@/interface/containers/MarketsContainer';
import styles from './page.module.css';

export default function AppPage() {
  return (
    <>
      <header className={styles.head}>
        <p className={styles.role}>For traders: compare baskets, open one for a quote, then review the simulation before you sign.</p>
        <h1 className={styles.title}>Markets</h1>
        <p className={styles.lede}>Compare exposure and risk. Open a basket to review a buy or sell quote.</p>
      </header>
      <MarketsContainer />
      <p className={styles.note}>Value per share is a reference, not an executable quote. Risk grades describe volatility, not expected return.</p>
    </>
  );
}

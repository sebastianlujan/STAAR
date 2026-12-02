import Link from 'next/link';
import { StarrSymbol } from '../atoms/Symbol';
import { HooksMenu } from './HooksMenu';
import styles from './NavBar.module.css';

export function NavBar() {
  return (
    <header className={styles.bar}>
      <Link className={styles.brand} href="/" aria-label="STARR home">
        <StarrSymbol size={28} />
        <span>STARR</span>
      </Link>
      <nav className={styles.nav} aria-label="Primary">
        <HooksMenu />
        <Link className={styles.app} href="/app">
          App
        </Link>
      </nav>
    </header>
  );
}

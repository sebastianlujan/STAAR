import Link from 'next/link';
import { StarrSymbol } from '../atoms/Symbol';
import styles from './NavBar.module.css';

const LINKS = [
  { href: '#observatory', label: 'Observatory' },
  { href: '#plate-1', label: 'How it works' },
  { href: 'https://github.com/sebastianlujan/STAAR/blob/develop/docs/risk-oracle.md', label: 'Research' },
] as const;

export function NavBar() {
  return (
    <header className={styles.bar}>
      <Link className={styles.brand} href="/" aria-label="STARR home">
        <StarrSymbol size={28} />
        <span>STARR</span>
      </Link>
      <nav className={styles.nav} aria-label="Primary">
        {LINKS.map((link) => (
          <a key={link.href} className={styles.link} href={link.href}>
            {link.label}
          </a>
        ))}
        <Link className={styles.app} href="/app">
          Explore the demo
        </Link>
      </nav>
    </header>
  );
}

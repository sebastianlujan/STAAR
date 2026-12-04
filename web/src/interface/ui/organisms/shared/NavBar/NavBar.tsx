import Link from 'next/link';
import { StarrSymbol } from '../../../atoms/Symbol/Symbol';
import styles from './NavBar.module.css';

const LINKS = [
  { href: '#baskets', label: 'Baskets' },
  { href: '#plate-1', label: 'How it works' },
  { href: 'https://github.com/sebastianlujan/STAAR/blob/develop/README.md', label: 'Docs' },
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
          Launch app
        </Link>
      </nav>
    </header>
  );
}

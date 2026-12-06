import Link from 'next/link';
import styles from './NavBar.module.css';

const LINKS = [
  { href: '#baskets', label: 'Baskets' },
  { href: '#plate-1', label: 'How it works' },
  { href: 'https://github.com/sebastianlujan/STAAR/blob/develop/README.md', label: 'Docs' },
] as const;

export function NavBar() {
  return (
    <header className={styles.bar}>
      <Link className={styles.brand} href="/" aria-label="Starr home">
        Starr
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

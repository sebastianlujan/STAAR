import Link from 'next/link';
import type { ReactNode } from 'react';
import { APP_ROUTES, type AppRoute } from './appRoutes';
import styles from './AppTopBar.module.css';

export type AppTopBarProps = { active: AppRoute['key'] | null; status: ReactNode };

export function AppTopBar({ active, status }: AppTopBarProps) {
  return (
    <header className={styles.bar}>
      <Link className={styles.brand} href="/" aria-label="Starr home">
        Starr
      </Link>
      <nav className={styles.nav} aria-label="App">
        {APP_ROUTES.map((route) => (
          <Link key={route.key} href={route.href} className={styles.link} aria-current={route.key === active ? 'page' : undefined}>
            {route.label}
          </Link>
        ))}
      </nav>
      <div className={styles.status}>{status}</div>
    </header>
  );
}

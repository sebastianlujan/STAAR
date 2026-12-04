import Link from 'next/link';
import type { ReactNode } from 'react';
import { APP_ROUTES, type AppRoute } from './appRoutes';
import styles from './AppTopBar.module.css';

export type AppTopBarProps = { active: AppRoute['key'] | null; status: ReactNode };

function Wordmark({ className }: { className?: string }) {
  return (
    <Link className={className} href="/" aria-label="Starr home">
      Starr
    </Link>
  );
}

export function AppTopBar({ active, status }: AppTopBarProps) {
  return (
    <>
      <aside className={styles.sidebar} aria-label="Main navigation">
        <Wordmark className={styles.brand} />
        <p className={styles.eyebrow}>Workspace</p>
        <nav className={styles.nav} aria-label="Workspace">
          {APP_ROUTES.map((route) => (
            <Link key={route.key} href={route.href} className={styles.link} aria-current={route.key === active ? 'page' : undefined}>
              {route.label}
            </Link>
          ))}
        </nav>
      </aside>
      <header className={styles.bar}>
        <Wordmark className={styles.mobileBrand} />
        <div className={styles.status}>{status}</div>
      </header>
    </>
  );
}

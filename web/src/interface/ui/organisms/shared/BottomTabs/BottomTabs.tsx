import Link from 'next/link';
import { APP_ROUTES, type AppRoute } from '../appRoutes';
import styles from './BottomTabs.module.css';

export function BottomTabs({ active }: { active: AppRoute['key'] | null }) {
  return (
    <nav className={styles.tabs} aria-label="App sections">
      {APP_ROUTES.map((route) => (
        <Link key={route.key} href={route.href} className={styles.tab} aria-current={route.key === active ? 'page' : undefined}>
          {route.label}
        </Link>
      ))}
    </nav>
  );
}

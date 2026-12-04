import Link from 'next/link';
import styles from './LocalTabs.module.css';

export type LocalTab = { key: string; label: string; href: string };

// URL-driven local views: each tab is a link so the view survives reload and sharing
export function LocalTabs({ tabs, active, label }: { tabs: readonly LocalTab[]; active: string; label: string }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} className={styles.tab} aria-current={tab.key === active ? 'page' : undefined} scroll={false}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './Workspace.module.css';

export { styles as ws };

export function Arrow() {
  return (
    <svg className={styles.arrow} aria-hidden="true" viewBox="0 0 24 24">
      <path d="M5 12h14M14 7l5 5-5 5" />
    </svg>
  );
}

export function PageHead({ role, title, lede, children }: { role?: string; title: string; lede: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.pageHead}>
      <div>
        {role ? <div className={styles.roleContext}>{role}</div> : null}
        <h1>{title}</h1>
        <p>{lede}</p>
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({ title, lede, aside }: { title: ReactNode; lede?: ReactNode; aside?: ReactNode }) {
  return (
    <div className={styles.sectionTitle}>
      <div>
        <h2>{title}</h2>
        {lede ? <p>{lede}</p> : null}
      </div>
      {typeof aside === 'string' ? <span className={styles.aside}>{aside}</span> : aside}
    </div>
  );
}

export function LocalNav({ tabs, active, label }: { tabs: readonly { key: string; label: string; href: string }[]; active: string; label: string }) {
  return (
    <nav className={styles.localNav} aria-label={label}>
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.key === active ? 'page' : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className={styles.textButton} href={href}>
      {children} <Arrow />
    </Link>
  );
}

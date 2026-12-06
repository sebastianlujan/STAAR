import Link from 'next/link';
import type { ReactNode } from 'react';
import { APP_ROUTES, type AppRoute } from '../appRoutes';
import styles from './AppTopBar.module.css';

export type AppTopBarProps = {
  active: AppRoute['key'] | null;
  status: ReactNode;
  network?: ReactNode;
  crumb?: readonly string[];
  navOpen?: boolean;
  onNav?: (open: boolean) => void;
};

const NAV_ICONS: Record<AppRoute['key'], string> = {
  markets: 'M3 17h3V9H3zM10 17h3V5h-3zM17 17h3V11h-3z',
  portfolio: 'M4 7h16v12H4zM7 7V4h10v3M4 12h16',
  earn: 'M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12z',
  curate: 'M12 4v16M4 12h16',
  protocol: 'M12 3l8 4v6c0 4-8 8-8 8S4 17 4 13V7zM8 12l3 3 5-6',
};

function Wordmark({ className }: { className?: string }) {
  return (
    // `/` is the static landing.html rewrite, not a route: a plain anchor loads it fully and is never prefetched
    <a className={className} aria-label="Starr home" href="/">
      Starr
    </a>
  );
}

export function SidebarNetwork({ label }: { label: string }) {
  return (
    <div className={styles.network} title={label}>
      <span className={styles.dot} aria-hidden="true" />
      <span>{label.replace(/^STARR\s+/i, '')}</span>
    </div>
  );
}

export function AppTopBar({ active, status, network, crumb = [], navOpen = false, onNav }: AppTopBarProps) {
  return (
    <>
      <aside id="sidebar" className={styles.sidebar} data-open={navOpen} aria-label="Main navigation">
        <div className={styles.brandline}>
          <Wordmark className={styles.brand} />
          <button type="button" className={styles.dismiss} aria-label="Close navigation" onClick={() => onNav?.(false)}>
            ×
          </button>
        </div>
        <p className={styles.eyebrow}>Workspace</p>
        <nav className={styles.nav} aria-label="Workspace">
          {APP_ROUTES.map((route) => (
            <Link key={route.key} href={route.href} className={styles.link} aria-current={route.key === active ? 'page' : undefined}>
              <svg className={styles.icon} aria-hidden="true" viewBox="0 0 24 24">
                <path d={NAV_ICONS[route.key]} />
              </svg>
              {route.label}
            </Link>
          ))}
        </nav>
        {network ? <div className={styles.sideBottom}>{network}</div> : null}
      </aside>
      {navOpen ? <div className={styles.scrim} aria-hidden="true" onClick={() => onNav?.(false)} /> : null}
      <header className={styles.bar}>
        <div className={styles.topLeft}>
          <button type="button" className={styles.menuToggle} aria-label="Open navigation" aria-controls="sidebar" aria-expanded={navOpen} onClick={() => onNav?.(true)}>
            <svg className={styles.icon} aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          {crumb.length > 0 ? (
            <div className={styles.crumb}>
              {crumb.map((part, i) =>
                i === crumb.length - 1 ? (
                  <strong key={part}>{part}</strong>
                ) : (
                  <span key={part} className={styles.crumbPart}>
                    {part}
                    <span aria-hidden="true">/</span>
                  </span>
                ),
              )}
            </div>
          ) : null}
        </div>
        <div className={styles.status}>{status}</div>
      </header>
    </>
  );
}

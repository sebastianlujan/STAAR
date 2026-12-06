'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { basketInfoOf } from '../../../domain/basketInfo';
import { APP_ROUTES, activeRouteOf } from '../../ui/organisms/shared/appRoutes';
import { AppTopBar, SidebarNetwork } from '../../ui/organisms/shared/AppTopBar/AppTopBar';
import { DataSourceBadgeContainer } from './DataSourceBadgeContainer';
import { NetworkPillContainer } from './NetworkPillContainer';
import { useServices } from '../../ServicesProvider';
import { WalletContainer } from './WalletContainer';
import styles from './AppShellContainer.module.css';

function crumbOf(pathname: string, active: ReturnType<typeof activeRouteOf>): string[] {
  if (pathname.startsWith('/app/b/')) {
    const id = decodeURIComponent(pathname.slice('/app/b/'.length).split('/')[0] ?? '');
    return ['Markets', basketInfoOf(id)?.symbol ?? 'Basket'];
  }
  const label = APP_ROUTES.find((route) => route.key === active)?.label;
  return label ? ['Workspace', label] : [];
}

export function AppShellContainer({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = activeRouteOf(pathname);
  const services = useServices();
  const source = services.status === 'ready' ? services.services.source : null;
  const [offline, setOffline] = useState(false);
  useEffect(() => (source?.kind === 'fork' ? source.watchHealth((health) => setOffline(health === 'offline'), () => setOffline(true)) : undefined), [source]);
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);
  return (
    <div className={styles.shell}>
      <AppTopBar
        active={active}
        crumb={crumbOf(pathname, active)}
        navOpen={navOpen}
        onNav={setNavOpen}
        network={<NetworkPillContainer render={(label) => <SidebarNetwork label={label} />} />}
        status={<><DataSourceBadgeContainer /><WalletContainer /></>}
      />
      <main className={styles.main}>
        {offline ? (
          <div className={styles.offline} role="alert">
            <strong>Configured fork unavailable</strong>
            <p>Live balances, quotes and positions cannot be read. The app will retry automatically.</p>
            <button type="button" onClick={() => window.location.reload()}>
              Retry connection
            </button>
          </div>
        ) : null}
        {children}
        <footer className={styles.footer}>
          <span>{source?.kind === 'demo' ? 'Illustrative demo workspace' : 'Local fork snapshot'}</span>
          <span>Share values in USD · Trades quoted in USDG</span>
        </footer>
      </main>
    </div>
  );
}

'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { APP_ROUTES, activeRouteOf } from '../ui/organisms/appRoutes';
import { AppTopBar, SidebarNetwork } from '../ui/organisms/AppTopBar';
import { BottomTabs } from '../ui/organisms/BottomTabs';
import { DataSourceBadgeContainer } from './DataSourceBadgeContainer';
import { NetworkPillContainer } from './NetworkPillContainer';
import { WalletContainer } from './WalletContainer';
import styles from './AppShellContainer.module.css';

function crumbOf(pathname: string, active: ReturnType<typeof activeRouteOf>): string[] {
  if (pathname.startsWith('/app/b/')) return ['Markets', 'Basket'];
  const label = APP_ROUTES.find((route) => route.key === active)?.label;
  return label ? ['Workspace', label] : [];
}

export function AppShellContainer({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = activeRouteOf(pathname);
  return (
    <div className={styles.shell}>
      <AppTopBar
        active={active}
        crumb={crumbOf(pathname, active)}
        network={<NetworkPillContainer render={(label) => <SidebarNetwork label={label} />} />}
        status={<><DataSourceBadgeContainer /><WalletContainer /></>}
      />
      <main className={styles.main}>{children}</main>
      <BottomTabs active={active} />
    </div>
  );
}

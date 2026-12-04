'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { activeRouteOf } from '../ui/organisms/appRoutes';
import { AppTopBar } from '../ui/organisms/AppTopBar';
import { BottomTabs } from '../ui/organisms/BottomTabs';
import { DataSourceBadgeContainer } from './DataSourceBadgeContainer';
import { NetworkPillContainer } from './NetworkPillContainer';
import { WalletContainer } from './WalletContainer';
import styles from './AppShellContainer.module.css';

export function AppShellContainer({ children }: { children: ReactNode }) {
  const active = activeRouteOf(usePathname());
  return (
    <div className={styles.shell}>
      <div className={styles.art} aria-hidden="true" />
      <AppTopBar active={active} status={<><NetworkPillContainer /><DataSourceBadgeContainer /><WalletContainer /></>} />
      <main className={styles.main}>{children}</main>
      <BottomTabs active={active} />
    </div>
  );
}

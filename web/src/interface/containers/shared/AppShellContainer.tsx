'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { activeRouteOf } from '../../ui/organisms/shared/appRoutes';
import { AppTopBar } from '../../ui/organisms/shared/AppTopBar/AppTopBar';
import { BottomTabs } from '../../ui/organisms/shared/BottomTabs/BottomTabs';
import { DataSourceBadgeContainer } from './DataSourceBadgeContainer';
import { NetworkPillContainer } from './NetworkPillContainer';
import { WalletContainer } from './WalletContainer';
import styles from './AppShellContainer.module.css';

export function AppShellContainer({ children }: { children: ReactNode }) {
  const active = activeRouteOf(usePathname());
  return (
    <div className={styles.shell}>
      <AppTopBar active={active} status={<><NetworkPillContainer /><WalletContainer /></>} />
      <main className={styles.main}>{children}</main>
      <BottomTabs active={active} />
      <DataSourceBadgeContainer />
    </div>
  );
}

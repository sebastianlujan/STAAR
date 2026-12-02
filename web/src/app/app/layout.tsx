import type { ReactNode } from 'react';
import { DataSourceBadgeContainer } from '@/interface/containers/DataSourceBadgeContainer';
import { ServicesProvider } from '@/interface/ServicesProvider';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ServicesProvider>
      <DataSourceBadgeContainer />
      {children}
    </ServicesProvider>
  );
}

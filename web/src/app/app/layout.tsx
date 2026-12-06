import { Suspense, type ReactNode } from 'react';
import { AppShellContainer } from '@/interface/containers/shared/AppShellContainer';
import { ServicesProvider } from '@/interface/ServicesProvider';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ServicesProvider>
      <Suspense><AppShellContainer>{children}</AppShellContainer></Suspense>
    </ServicesProvider>
  );
}

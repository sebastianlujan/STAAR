import type { ReactNode } from 'react';
import { Footer } from '@/interface/ui/organisms/shared/Footer/Footer';
import { NavBar } from '@/interface/ui/organisms/shared/NavBar/NavBar';

export default function LandingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NavBar />
      {children}
      <Footer />
    </>
  );
}

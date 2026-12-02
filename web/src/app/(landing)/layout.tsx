import type { ReactNode } from 'react';
import { Footer } from '@/interface/ui/organisms/Footer';
import { NavBar } from '@/interface/ui/organisms/NavBar';

export default function LandingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NavBar />
      {children}
      <Footer />
    </>
  );
}

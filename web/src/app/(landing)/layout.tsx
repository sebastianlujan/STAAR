import type { ReactNode } from 'react';
import s from '@/interface/ui/organisms/Landing.module.css';
import { LandingHeader } from '@/interface/ui/organisms/LandingIslands';

export default function LandingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={s.landing}>
      <a className={s.skip} href="#perspective">
        Skip to the product
      </a>
      <LandingHeader />
      {children}
    </div>
  );
}

import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import '@/interface/styles/tokens.css';
import '@/interface/styles/globals.css';

const serif = localFont({
  src: '../interface/fonts/NotoSerifDisplay-Regular.woff',
  weight: '400',
  display: 'swap',
  variable: '--font-serif',
});
const sans = localFont({
  src: [
    { path: '../interface/fonts/OpenSans-Regular.woff', weight: '400' },
    { path: '../interface/fonts/OpenSans-Semibold.woff', weight: '600' },
  ],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'STARR',
  description: 'Risk-graded, auction-managed tokenized-stock baskets on Uniswap v4',
  icons: { icon: '/brand/favicon.svg' },
};

// cover lets the env(safe-area-inset-*) paddings take effect on notched phones
export const viewport: Viewport = { viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}

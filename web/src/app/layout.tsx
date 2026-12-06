import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import '@/interface/styles/tokens.css';
import '@/interface/styles/globals.css';

const sans = localFont({
  src: '../interface/fonts/Geist-Variable.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-sans',
});
const mono = localFont({
  src: '../interface/fonts/GeistMono-Regular.woff2',
  weight: '400',
  display: 'swap',
  variable: '--font-mono',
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
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

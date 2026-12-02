import type { Metadata } from 'next';
import { Noto_Serif_Display, Open_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import '@/interface/styles/tokens.css';
import '@/interface/styles/globals.css';

const serif = Noto_Serif_Display({ subsets: ['latin'], display: 'swap', variable: '--font-serif' });
const sans = Open_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'STARR',
  description: 'Risk-graded, auction-managed tokenized-stock baskets on Uniswap v4',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}

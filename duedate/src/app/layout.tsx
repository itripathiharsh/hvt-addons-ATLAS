import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, Inter_Tight, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const serif = Instrument_Serif({ weight: '400', style: ['normal', 'italic'], subsets: ['latin'], variable: '--ff-serif', display: 'swap' });
const sans = Inter_Tight({ subsets: ['latin'], variable: '--ff-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--ff-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Duedate — statutory compliance calendar for Indian companies', template: '%s · Duedate' },
  description: 'Duedate works out which PF, ESI, TDS, professional tax and labour filings apply to your company, puts them on one calendar with owners, and keeps the proof. By HVT.',
};

export const viewport: Viewport = { themeColor: '#FBFAF7' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import { appUrl } from '@/lib/security';
import './globals.css';

const display = Fraunces({ subsets: ['latin'], variable: '--font-display', axes: ['opsz', 'SOFT'], display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--font-ui', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code', weight: ['400', '500'], display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: 'Hirewise · Careers sites and employee referrals', template: '%s' },
  description:
    'A careers site your company is proud of, plus an employee referral programme with fair attribution, bonuses after probation and a leaderboard. An Atlas add-on by HVT.',
};

export const viewport: Viewport = { themeColor: '#FAF8F5', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}

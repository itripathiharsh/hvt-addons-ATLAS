import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Standup · async daily check-ins", template: "%s · Standup" },
  description: "Replace the daily status meeting with a 60-second written check-in. Blockers first, one summary for the lead, and it skips holidays and leave. An add-on for Atlas, by HVT.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

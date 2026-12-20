import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Pulse · anonymous pulse surveys and eNPS for Indian teams", template: "%s · Pulse" },
  description:
    "One-minute check-ins every two weeks. Answers are stored without names, and any group under five people stays hidden, even from HR. eNPS, onboarding and exit surveys. An Atlas add-on by HVT.",
  icons: { icon: "/brand/mark.png" },
};

export const viewport: Viewport = { themeColor: "#f7f6f8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import { Toaster } from "@/components/Toaster";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Deskly · desks, rooms and visitor passes for hybrid offices", template: "%s · Deskly" },
  description: "Book office days on a floor plan, book meeting rooms, and check visitors in with a QR pass. Built for Indian hybrid teams. An Atlas add-on by HVT.",
  icons: { icon: "/brand/mark.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1220", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}

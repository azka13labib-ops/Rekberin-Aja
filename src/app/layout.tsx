import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SandboxBanner } from "@/components/sandbox-banner";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Rekberin — Rekber Otomatis 24/7",
    template: "%s · Rekberin",
  },
  description:
    "Rekber otomatis 24/7 untuk transaksi akun game, item digital, dan jasa. Verifikasi QRIS & Virtual Account di bawah 5 detik, log permanen, checklist anti-hackback, dan proteksi auto-release 24 jam.",
  applicationName: "Rekberin",
  keywords: [
    "rekber",
    "rekening bersama",
    "escrow",
    "jual beli akun game",
    "QRIS",
    "Roblox",
    "Mobile Legends",
    "Valorant",
    "Genshin Impact",
  ],
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${jakarta.variable} ${jetbrains.variable} bg-background`}>
      <body className="min-h-dvh overflow-x-clip bg-background font-sans text-foreground antialiased">
        <SandboxBanner />
        {children}
      </body>
    </html>
  );
}

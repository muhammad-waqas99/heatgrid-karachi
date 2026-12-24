import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk.woff2",
  variable: "--font-space",
  weight: "300 700",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "City map | HeatGrid Karachi", template: "%s | HeatGrid Karachi" },
  description: "Water and shade, waste reports and community cleanups in Karachi.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F5ED" },
    { media: "(prefers-color-scheme: dark)", color: "#0B232A" },
  ],
};

async function previewStart() {
  await connection();
  return Date.now();
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const startedAt = await previewStart();
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body>
        <AppShell startedAt={startedAt}>{children}</AppShell>
      </body>
    </html>
  );
}

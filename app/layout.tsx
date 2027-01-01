import SwRegister from "@/components/SwRegister";
import BottomNav from "@/components/BottomNav";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Nunito, Quicksand } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ClearMind \u2661",
  description: "A little less overwhelm, one step at a time.",
  applicationName: "ClearMind",
  appleWebApp: {
    capable: true,
    title: "ClearMind",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#cdbef0",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} ${quicksand.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col pb-20" suppressHydrationWarning>
        {children}
      <SwRegister />
        <Suspense fallback={null}><BottomNav /></Suspense>
      </body>
    </html>
  );
}

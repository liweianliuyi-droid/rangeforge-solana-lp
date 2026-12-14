import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RangeForge | Solana LP Position Planner & No-Bias DEX Backtester",
  description:
    "Backtest concentrated liquidity ranges, impermanent loss, rebalance slippage drag, and directional rules across Solana crypto, tokenized equities, and commodities powered by CoinGecko Onchain API.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col selection:bg-amber-500/30 selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}

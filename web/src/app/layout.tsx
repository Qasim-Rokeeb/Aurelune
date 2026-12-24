import type { Metadata } from "next";
import { Abril_Fatface, Chivo, JetBrains_Mono } from "next/font/google";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import "./globals.css";

// Fonts: Abril Fatface (display, pot figure and headlines), Chivo (UI), JetBrains Mono (addresses).
const chivo = Chivo({ variable: "--font-chivo", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });
const abril = Abril_Fatface({ variable: "--font-abril", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: `${APP_NAME}: no-loss prize savings on Stellar`,
  description: `${APP_TAGLINE} Deposit USDC, keep your principal, and win the interest it earns on Blend. Stellar testnet demo.`,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${chivo.variable} ${jetbrains.variable} ${abril.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

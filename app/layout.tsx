import type { Metadata } from "next";
import Script from "next/script";
import { Space_Grotesk, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "SWE Tier Rank — Where does your resume fit?",
  description:
    "Upload your resume PDF. Gemini Decision 1 scores your fit against the Top 250 companies on SWE Tier List in a single Decisions API pass.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const goatCode = process.env.NEXT_PUBLIC_GOATCOUNTER_CODE?.trim();
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#09090b] text-zinc-100">
        {children}
        {goatCode ? (
          <Script
            src="https://gc.zgo.at/count.js"
            data-goatcounter={`https://${goatCode}.goatcounter.com/count`}
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}

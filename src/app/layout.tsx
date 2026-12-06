import type { Metadata } from "next";
import { Instrument_Sans, JetBrains_Mono, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

// Schibsted Grotesk (headings): a newsroom grotesk with sturdy, slightly condensed caps, at home in a records office.
// Instrument Sans (body/UI): open apertures, readable at 13-15px in dense tables.
// JetBrains Mono: only hashes, roll numbers and code, never as decoration.
const display = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"], weight: ["600", "700", "800"] });
const body = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const code = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: "Proofline · Placement intelligence on verified skills",
  description: "Evidence-based skill profiles, gap-bridging and campus hiring workflows for colleges.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${code.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

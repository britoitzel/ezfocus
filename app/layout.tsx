import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "EZFocus",
  description: "Short quizzes from your own class material, at the right time.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col font-sans">
        {children}
        <footer className="px-4 py-6 text-center text-base text-muted">Made for MIS325.</footer>
      </body>
    </html>
  );
}

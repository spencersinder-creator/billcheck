import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Disclaimer } from "@/components/Disclaimer";

export const metadata: Metadata = {
  title: "BillCheck: find errors in your medical bill",
  description: "Understand your medical bill in plain English, spot likely errors, and get a ready-to-send letter in minutes.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f7169" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
          <nav className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-xl font-bold text-brand-700">
              BillCheck
            </Link>
            <div className="flex items-center gap-1 whitespace-nowrap text-sm font-medium sm:gap-3 sm:text-base">
              <Link href="/tracker" className="rounded-lg px-2 py-2 hover:bg-slate-100 sm:px-3">
                My cases
              </Link>
              <Link href="/privacy" className="rounded-lg px-2 py-2 hover:bg-slate-100 sm:px-3">
                Privacy
              </Link>
              <Link href="/start" className="rounded-lg bg-brand-600 px-3 py-2 text-white hover:bg-brand-700">
                <span className="sm:hidden">Upload</span>
                <span className="hidden sm:inline">Upload a bill</span>
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">{children}</main>
        <footer className="mx-auto max-w-4xl space-y-2 px-4 pb-10 pt-4">
          <Disclaimer compact />
          <p className="text-sm text-slate-500">
            Your uploads are encrypted and deleted after 30 days unless you save the case. <Link className="underline" href="/privacy">Privacy &amp; delete my data</Link>
          </p>
        </footer>
      </body>
    </html>
  );
}

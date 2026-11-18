import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "WAVE — Workplace Activity Vision & Evaluation",
    template: "%s · WAVE",
  },
  description:
    "WAVE turns camera and sensor signals into clear workplace activity insight: presence detection, activity classification and operational analytics in one secure dashboard.",
  applicationName: "WAVE",
  keywords: [
    "workplace analytics",
    "activity monitoring",
    "computer vision",
    "presence detection",
    "operational insight",
  ],
  authors: [{ name: "WAVE" }],
  openGraph: {
    title: "WAVE — Workplace Activity Vision & Evaluation",
    description:
      "Computer vision and sensor fusion for workplace activity insight, delivered through a secure analytics dashboard.",
    type: "website",
    siteName: "WAVE",
  },
  robots: { index: true, follow: true },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#121c36",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-screen antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
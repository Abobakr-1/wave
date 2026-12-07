import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { THEME_INIT_SCRIPT } from "@/components/ui/ThemeToggle";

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
    default: "WAVE — Workplace Activity Insight",
    template: "%s · WAVE",
  },
  description:
    "WAVE gives organisations a clear, evidence-based view of workplace activity: who is present, how much active time is recorded, and how activity trends across teams — in one secure dashboard.",
  applicationName: "WAVE",
  keywords: [
    "workplace analytics",
    "workplace activity",
    "occupancy insight",
    "utilisation",
    "operational insight",
  ],
  authors: [{ name: "WAVE" }],
  openGraph: {
    title: "WAVE — Workplace Activity Insight",
    description:
      "A clear, evidence-based view of workplace activity — presence, recorded active time and trends across teams.",
    type: "website",
    siteName: "WAVE",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "WAVE — Workplace Activity Insight",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "WAVE — Workplace Activity Insight",
    description:
      "A clear, evidence-based view of workplace activity — presence, recorded active time and trends across teams.",
    images: ["/og-image.png"],
  },
  robots: { index: true, follow: true },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
};

export const viewport: Viewport = {
  themeColor: "#121c36",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sora.variable}`}
      style={{ colorScheme: "light" }}
      suppressHydrationWarning
    >
      <head>
        {/* Applies the stored/system theme before first paint to avoid a flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-surface antialiased">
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
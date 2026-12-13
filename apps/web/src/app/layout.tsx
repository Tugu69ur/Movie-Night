import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/layout/app-shell";
import { SiteFooter } from "@/components/layout/site-footer";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteNav } from "@/components/layout/site-nav";
import { getViewer } from "@/lib/api";
import { hasClientEnv } from "@/lib/env";

const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: { default: "Movie Night", template: "%s · Movie Night" },
  description: "A place to publish and watch short films.",
  openGraph: { siteName: "Movie Night", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0f",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Guarded rather than wrapped in try/catch: catching here would also swallow the dynamic-render
  // signal `cookies()` raises during a build, and quietly mark the whole site static.
  const viewer = hasClientEnv() ? await getViewer() : null;

  return (
    <html lang="en" data-scroll-behavior="smooth" className={manrope.variable}>
      <body className={`${manrope.className} flex min-h-screen flex-col antialiased`}>
        <Providers viewer={viewer}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
          >
            Skip to content
          </a>
          <AppShell
            header={
              <>
                <OfflineBanner />
                <SiteHeader />
              </>
            }
            nav={<SiteNav />}
            footer={<SiteFooter />}
          >
            {children}
          </AppShell>
        </Providers>
      </body>
    </html>
  );
}

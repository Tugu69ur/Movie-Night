import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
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

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "600"],
  style: ["italic", "normal"],
  display: "swap",
  variable: "--font-editorial",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://8kino.live";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "8kino — Монгол богино кино", template: "%s · 8kino" },
  description: "8kino — монгол богино, үргэлжилсэн болон олон ангит киног үнэ төлбөргүй үзэх веб киноны сайт.",
  alternates: { canonical: "/" },
  openGraph: {
    siteName: "8kino",
    type: "website",
    locale: "mn_MN",
    url: siteUrl,
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b10",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Guarded rather than wrapped in try/catch: catching here would also swallow the dynamic-render
  // signal `cookies()` raises during a build, and quietly mark the whole site static.
  const viewer = hasClientEnv() ? await getViewer() : null;

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "8kino",
    alternateName: "8 kino",
    url: siteUrl,
    inLanguage: "mn",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <html
      lang="mn"
      data-scroll-behavior="smooth"
      className={`${manrope.variable} ${cormorant.variable}`}
    >
      <body className={`${manrope.className} flex min-h-screen flex-col antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <Providers viewer={viewer}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
          >
            Үндсэн хэсэг рүү алгасах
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

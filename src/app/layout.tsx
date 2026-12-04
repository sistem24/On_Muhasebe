import type { ReactNode } from "react";

import type { Metadata, Viewport } from "next";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_CONFIG } from "@/config/app-config";
import { absoluteUrl, SEO } from "@/config/seo";
import { env } from "@/lib/env";
import { fontVars } from "@/lib/fonts/registry";
import { PREFERENCE_DEFAULTS } from "@/lib/preferences/preferences-config";
import { ThemeBootScript } from "@/scripts/theme-boot";
import { PreferencesStoreProvider } from "@/stores/preferences/preferences-provider";

import "./globals.css";

/**
 * Kök meta verisi. Başlık şablonu bilinçli olarak kullanılmaz: sayfa başlıkları marka adını
 * kendi içinde taşır (ör. "Kontrol Paneli | OnMuhasebe SaaS"). Landing ve yasal sayfalar
 * `createPageMetadata` ile kendi canonical/OG alanlarını üretir.
 */
export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.url),
  applicationName: SEO.siteName,
  title: { default: SEO.homeTitle },
  description: SEO.description,
  keywords: [...SEO.keywords],
  authors: [{ name: SEO.siteName, url: absoluteUrl("/") }],
  creator: SEO.siteName,
  publisher: SEO.siteName,
  category: "İşletme yazılımı",
  classification: "Ön muhasebe, finans, stok ve fatura yönetimi",
  referrer: "strict-origin-when-cross-origin",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    siteName: SEO.siteName,
    locale: SEO.locale,
    url: absoluteUrl("/"),
    title: SEO.homeTitle,
    description: SEO.description,
    images: [
      {
        url: absoluteUrl(SEO.ogImage.path),
        width: SEO.ogImage.width,
        height: SEO.ogImage.height,
        alt: SEO.ogImage.alt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO.homeTitle,
    description: SEO.description,
    images: [absoluteUrl(SEO.ogImage.path)],
  },
  robots: env.SEO_BLOCK_INDEXING
    ? { index: false, follow: false, nocache: true }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
        },
      },
  appleWebApp: {
    capable: true,
    title: SEO.shortName,
    statusBarStyle: "default",
  },
  verification: {
    ...(env.GOOGLE_SITE_VERIFICATION ? { google: env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(env.YANDEX_VERIFICATION ? { yandex: env.YANDEX_VERIFICATION } : {}),
    ...(env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": env.BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const {
    theme_mode,
    theme_preset,
    content_layout,
    navbar_style,
    sidebar_variant,
    sidebar_collapsible,
    font,
    font_scale,
    table_density,
  } = PREFERENCE_DEFAULTS;

  return (
    <html
      lang="tr"
      data-theme-mode={theme_mode}
      data-theme-preset={theme_preset}
      data-content-layout={content_layout}
      data-navbar-style={navbar_style}
      data-sidebar-variant={sidebar_variant}
      data-sidebar-collapsible={sidebar_collapsible}
      data-font={font}
      data-font-scale={font_scale}
      data-density={table_density}
      suppressHydrationWarning
    >
      <head>
        {/* Applies theme and layout preferences on load to avoid flicker and unnecessary server rerenders. */}
        <ThemeBootScript />
      </head>
      <body className={`${fontVars} min-h-screen antialiased`}>
        <TooltipProvider>
          <PreferencesStoreProvider initialValues={PREFERENCE_DEFAULTS}>
            {children}
            <Toaster />
          </PreferencesStoreProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}

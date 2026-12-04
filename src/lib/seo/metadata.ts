import type { Metadata } from "next";

import { absoluteUrl, SEO } from "@/config/seo";
import { env } from "@/lib/env";

export interface PageMetadataOptions {
  title: string;
  /** `true` ise başlık şablonu uygulanmaz (ana sayfa gibi tam başlıklar için). */
  absoluteTitle?: boolean;
  description: string;
  /** Kök göreli yol: "/", "/yasal/aydinlatma-metni"... */
  path: string;
  keywords?: readonly string[];
  type?: "website" | "article";
  /** Landing dışındaki özel/önizleme sayfaları için. */
  noIndex?: boolean;
  /** ISO 8601 tarih; yalnız `type: "article"` sayfalarda kullanılır. */
  modifiedTime?: string;
}

/**
 * Sayfa meta verisini tek biçimde üretir: canonical, Open Graph, Twitter ve robots.
 * Yeni bir herkese açık sayfa eklerken bu yardımcıyı kullanın; alanları elle yazmayın.
 */
export function createPageMetadata({
  title,
  absoluteTitle = false,
  description,
  path,
  keywords,
  type = "website",
  noIndex = false,
  modifiedTime,
}: PageMetadataOptions): Metadata {
  const canonical = absoluteUrl(path);
  /** `title` şablonu yalnız `<title>` etiketine uygulanır; OG/Twitter başlığı markayı kendisi taşımalıdır. */
  const socialTitle = absoluteTitle ? title : `${title} | ${SEO.shortName}`;
  const image = {
    url: absoluteUrl(SEO.ogImage.path),
    width: SEO.ogImage.width,
    height: SEO.ogImage.height,
    alt: SEO.ogImage.alt,
  };
  const indexable = !noIndex && !env.SEO_BLOCK_INDEXING;

  const openGraph: Metadata["openGraph"] =
    type === "article"
      ? {
          type: "article",
          locale: SEO.locale,
          siteName: SEO.siteName,
          url: canonical,
          title: socialTitle,
          description,
          images: [image],
          ...(modifiedTime ? { modifiedTime } : {}),
        }
      : {
          type: "website",
          locale: SEO.locale,
          siteName: SEO.siteName,
          url: canonical,
          title: socialTitle,
          description,
          images: [image],
        };

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    ...(keywords?.length ? { keywords: [...keywords] } : {}),
    alternates: { canonical: path },
    robots: indexable
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        }
      : { index: false, follow: false, nocache: true },
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [image.url],
    },
  };
}

/** Özel/oturum gerektiren alanlar için ortak indeksleme kapalı meta verisi. */
export const PRIVATE_AREA_METADATA: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

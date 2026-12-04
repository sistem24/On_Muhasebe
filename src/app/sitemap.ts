import type { MetadataRoute } from "next";

import { LEGAL_VERSION } from "@/config/legal";
import { absoluteUrl, SEO } from "@/config/seo";

const lastModified = (date: string) => new Date(`${date}T12:00:00+03:00`);

/**
 * Site haritası yalnızca herkese açık sayfaları içerir.
 *
 * Panel (`/dashboard/*`), kimlik doğrulama ve kurulum sayfaları oturum gerektirdiği ve
 * `noindex` döndüğü için buraya eklenmez. Yeni bir tanıtım/yasal sayfası açıldığında
 * buraya `path`, `changeFrequency` ve `priority` ile ekleyin.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const ogImage = absoluteUrl(SEO.ogImage.path);

  return [
    {
      url: absoluteUrl("/"),
      lastModified: lastModified(SEO.lastModified),
      changeFrequency: "weekly",
      priority: 1,
      images: [ogImage],
    },
    {
      url: absoluteUrl(SEO.routes.privacy),
      lastModified: lastModified(LEGAL_VERSION),
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: absoluteUrl(SEO.routes.terms),
      lastModified: lastModified(LEGAL_VERSION),
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: absoluteUrl(SEO.routes.cookies),
      lastModified: lastModified(LEGAL_VERSION),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}

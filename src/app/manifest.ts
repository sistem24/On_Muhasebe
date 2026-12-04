import type { MetadataRoute } from "next";

import { SEO } from "@/config/seo";

/**
 * Web uygulaması manifesti: ana ekrana ekleme, tema rengi ve uygulama kimliği.
 * `start_url` Landing'dir; oturum açmış kullanıcılar paneli kendi yer imlerinden açar.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SEO.siteName,
    short_name: SEO.shortName,
    description: SEO.description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#0a0a0a",
    lang: SEO.language,
    dir: "ltr",
    categories: ["business", "finance", "productivity"],
    icons: [
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

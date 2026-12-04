import type { ReactNode } from "react";

import type { Metadata } from "next";

import { SEO } from "@/config/seo";
import { JsonLd } from "@/lib/seo/json-ld";
import { organizationSchema, websiteSchema } from "@/lib/seo/structured-data";

/**
 * Herkese açık yüzey (Landing + yasal metinler) için ortak kabuk.
 *
 * Başlık şablonu yalnızca bu ağaçta uygulanır; yasal sayfa başlıkları marka adını
 * tekrar etmez, şablon otomatik ekler. Organization ve WebSite yapılandırılmış verisi
 * tüm herkese açık sayfalara buradan eklenir.
 */
export const metadata: Metadata = {
  title: {
    default: SEO.homeTitle,
    template: `%s | ${SEO.shortName}`,
  },
};

export default function ExternalLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      {children}
      <JsonLd data={[organizationSchema(), websiteSchema()]} />
    </>
  );
}

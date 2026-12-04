import { absoluteUrl, SEO } from "@/config/seo";
import { env } from "@/lib/env";

export type JsonLdObject = Record<string, unknown>;

const ORGANIZATION_ID = absoluteUrl("/#organization");
const WEBSITE_ID = absoluteUrl("/#website");

/**
 * Schema.org `Organization`: marka, alan adı ve logo.
 *
 * Yasal kimlik alanları yalnızca ortam değişkenlerinde tanımlıysa eklenir; tanımsızken
 * uydurma adres veya e-posta yayınlanmaz.
 */
export function organizationSchema(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SEO.siteName,
    alternateName: SEO.shortName,
    url: absoluteUrl("/"),
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(SEO.logo.path),
      width: SEO.logo.width,
      height: SEO.logo.height,
    },
    description: SEO.shortDescription,
    areaServed: {
      "@type": "Country",
      name: "Türkiye",
    },
    knowsLanguage: SEO.language,
    ...(env.LEGAL_ENTITY_NAME ? { legalName: env.LEGAL_ENTITY_NAME } : {}),
    ...(env.LEGAL_ENTITY_ADDRESS
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: env.LEGAL_ENTITY_ADDRESS,
            addressCountry: "TR",
          },
        }
      : {}),
    ...(env.LEGAL_CONTACT_EMAIL
      ? {
          email: env.LEGAL_CONTACT_EMAIL,
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer support",
            email: env.LEGAL_CONTACT_EMAIL,
            availableLanguage: SEO.language,
          },
        }
      : {}),
  };
}

/** Schema.org `WebSite`: sitenin adı, dili ve yayıncısı. */
export function websiteSchema(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: SEO.shortName,
    description: SEO.description,
    inLanguage: SEO.language,
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Landing için `SoftwareApplication`; fiyat/abonelik bilgisi bilinmediğinden `offers` eklenmez. */
export function softwareApplicationSchema(featureList: readonly string[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": absoluteUrl("/#software"),
    name: SEO.shortName,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Ön muhasebe ve işletme yönetimi",
    operatingSystem: "Web",
    browserRequirements: "Modern bir web tarayıcısı",
    url: absoluteUrl("/"),
    description: SEO.description,
    inLanguage: SEO.language,
    featureList: [...featureList],
    publisher: { "@id": ORGANIZATION_ID },
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** SSS bölümünden `FAQPage` üretir; soru ve cevap metinleri arayüzle aynı kaynaktan gelmelidir. */
export function faqPageSchema(items: readonly FaqItem[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

/**
 * `BreadcrumbList` üretir. `id`, `webPageSchema` içindeki `breadcrumb` referansıyla eşleşmelidir;
 * verilmezse son öğenin yolundan türetilir.
 */
export function breadcrumbSchema(items: readonly BreadcrumbItem[], id?: string): JsonLdObject {
  const lastPath = items.at(-1)?.path ?? "/";

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": id ?? absoluteUrl(`${lastPath}#breadcrumb`),
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export interface ListItemContent {
  name: string;
  description?: string;
}

/** Modül listesi gibi sıralı içerikler için `ItemList`. */
export function itemListSchema(name: string, items: readonly ListItemContent[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Thing",
        name: item.name,
        ...(item.description ? { description: item.description } : {}),
      },
    })),
  };
}

/** Yasal metinler için `WebPage`; yayıncı ve breadcrumb bağlantılarını kurar. */
export function webPageSchema(input: {
  name: string;
  description: string;
  path: string;
  modifiedTime: string;
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": absoluteUrl(`${input.path}#webpage`),
    url: absoluteUrl(input.path),
    name: input.name,
    description: input.description,
    inLanguage: SEO.language,
    dateModified: input.modifiedTime,
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORGANIZATION_ID },
    breadcrumb: { "@id": absoluteUrl(`${input.path}#breadcrumb`) },
  };
}

/** Yasal sayfaların breadcrumb listesi (Ana sayfa > belge). */
export function legalBreadcrumbs(name: string, path: string): BreadcrumbItem[] {
  return [
    { name: "Ana sayfa", path: "/" },
    { name, path },
  ];
}

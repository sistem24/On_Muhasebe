import { APP_CONFIG } from "@/config/app-config";
import { LEGAL_ROUTES } from "@/config/legal";

/**
 * SEO'nun tek kaynağı.
 *
 * Başlık, açıklama, anahtar kelime ve yapılandırılmış veri metinleri buradan beslenir.
 * Sayfa dosyalarında serbest metin yazmak yerine `createPageMetadata` (src/lib/seo/metadata.ts)
 * kullanın; böylece canonical, Open Graph ve Twitter alanları tutarlı kalır.
 */
const baseUrl = APP_CONFIG.url.replace(/\/+$/, "");

export const SEO = {
  siteName: APP_CONFIG.name,
  /** Başlık şablonunda ve kısa etiketlerde kullanılan marka adı. */
  shortName: "OnMuhasebe",
  /** Ana sayfanın mutlak başlığı (şablon uygulanmaz). */
  homeTitle: "OnMuhasebe — Ön Muhasebe, Cari, Stok ve Fatura Programı",
  /** Ana sayfa ve varsayılan açıklama; 150-160 karakter aralığında tutulur. */
  description:
    "KOBİ'ler için bulut tabanlı ön muhasebe programı: cari hesap, stok, fatura, kasa/banka, çek ve raporlama tek panelde. Çok kiracılı, KVKK uyumlu.",
  shortDescription: "KOBİ'ler için çok kiracılı ön muhasebe, stok, fatura ve finans platformu.",
  locale: "tr_TR",
  language: "tr-TR",
  /** Sitemap `lastmod` değeri; ana sayfa içeriği değiştiğinde güncellenir. */
  lastModified: "2026-12-04",
  keywords: [
    "ön muhasebe programı",
    "bulut ön muhasebe",
    "kobi muhasebe yazılımı",
    "cari hesap takibi",
    "stok takip programı",
    "fatura programı",
    "e-fatura ön muhasebe",
    "kasa ve banka takibi",
    "çek senet takibi",
    "KDV tevkifatı hesaplama",
    "dövizli fatura",
    "çok kullanıcılı muhasebe",
    "muhasebe yazılımı",
    "işletme finans yönetimi",
  ],
  ogImage: {
    path: "/opengraph-image",
    width: 1200,
    height: 630,
    alt: "OnMuhasebe — KOBİ'ler için ön muhasebe, cari, stok, fatura ve finans platformu",
  },
  /**
   * Organization yapılandırılmış verisinde kullanılan kare logo. Google logo zengin sonucu SVG kabul
   * etmediğinden `apple-icon.tsx` tarafından üretilen 180×180 PNG kullanılır.
   */
  logo: {
    path: "/apple-icon",
    width: 180,
    height: 180,
  },
  /** Landing sayfa içi bölümler; hem menüde hem sitemap/JSON-LD içinde kullanılır. */
  sections: [
    { id: "ozellikler", label: "Özellikler" },
    { id: "moduller", label: "Modüller" },
    { id: "nasil-calisir", label: "Nasıl çalışır" },
    { id: "guvenlik", label: "Güvenlik" },
    { id: "kimler-icin", label: "Kimler için" },
    { id: "fiyatlandirma", label: "Fiyatlandırma" },
    { id: "sss", label: "SSS" },
  ],
  routes: {
    home: "/",
    register: "/auth/v2/register",
    login: "/auth/v2/login",
    privacy: LEGAL_ROUTES.privacy,
    terms: LEGAL_ROUTES.terms,
    cookies: "/yasal/cerez-politikasi",
  },
} as const;

/** Göreli yolu mutlak, kök alan adına ait bir adrese çevirir. */
export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Landing içi bölüm bağlantısı (`#ozellikler`) üretir. */
export function sectionHref(id: string): string {
  return `#${id}`;
}

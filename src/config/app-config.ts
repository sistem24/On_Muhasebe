import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

/**
 * Uygulama kimliği. Pazarlama metinleri (başlık, açıklama, anahtar kelime, OG görseli) burada değil,
 * `src/config/seo.ts` içinde tutulur; böylece SEO tek kaynaktan yönetilir.
 */
export const APP_CONFIG = {
  name: "OnMuhasebe SaaS",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  version: packageJson.version,
  copyright: `© ${currentYear}, OnMuhasebe SaaS.`,
} as const;

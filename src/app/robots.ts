import type { MetadataRoute } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { env } from "@/lib/env";

/** Arama ve yapay zekâ tarayıcıları için ortak tarama kuralları. */
const ALLOW = ["/", "/yasal/"];
const DISALLOW = ["/dashboard", "/admin", "/api/", "/auth/", "/onboarding", "/unauthorized"];

/**
 * Büyük dil modeli tarayıcıları için açık kayıtlar. `Content-Signal` standardı henüz taslak olduğundan
 * desteklemeyen botlar bunu yok sayar; genel `*` kuralı geçerli olmaya devam eder.
 */
const AI_CRAWLERS = [
  "OAI-SearchBot",
  "Claude-SearchBot",
  "Amzn-SearchBot",
  "GPTBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Google-Extended",
  "Amazonbot",
  "Bytespider",
  "CCBot",
  "Applebot-Extended",
] as const;

/**
 * Arama motoru kuralları.
 *
 * - Yalnızca Landing ve yasal metinler taranabilir; panel, kimlik doğrulama, kurulum ve API yolları kapalıdır.
 * - Public pazarlama içeriği arama ve yapay zekâ yanıtlarında kullanılabilir (ai-train=yes, search=yes,
 *   ai-input=yes). Oturum gerektiren alanlar bu iznin dışındadır.
 * - `SEO_BLOCK_INDEXING=true` iken (ön yayın) tüm site kapatılır.
 */
export default function robots(): MetadataRoute.Robots {
  const appUrl = new URL(APP_CONFIG.url);
  const sitemap = new URL("/sitemap.xml", appUrl).href;

  if (env.SEO_BLOCK_INDEXING) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
      sitemap,
    };
  }

  const common = {
    allow: ALLOW,
    disallow: DISALLOW,
    other: { "Content-Signal": "ai-train=yes, search=yes, ai-input=yes" },
  };

  return {
    rules: [{ userAgent: "*", ...common }, ...AI_CRAWLERS.map((userAgent) => ({ userAgent, ...common }))],
    sitemap,
    host: appUrl.host,
  };
}

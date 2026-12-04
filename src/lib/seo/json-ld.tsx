import type { JsonLdObject } from "@/lib/seo/structured-data";

interface JsonLdProps {
  data: JsonLdObject | JsonLdObject[];
}

/** `<` karakterini kaçırarak JSON-LD betiğinin HTML'e erken kapanmasını engeller. */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Yapılandırılmış veriyi sayfaya ekler. Yürütülebilir betik olmadığı için `next/script` değil,
 * ham `<script type="application/ld+json">` kullanılır (Next.js dokümantasyonundaki öneri).
 */
export function JsonLd({ data }: JsonLdProps) {
  return (
    // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD, serializeJsonLd ile kaçırılır.
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
  );
}

import { createCn } from "cn/config";

/**
 * Tipografi rol sınıfları (`globals.css` → `--text-<rol>`). `cn` bunları tanımazsa `text-<rol>` sınıflarını
 * metin rengi sanar ve `text-foreground` gibi renk sınıflarıyla çakıştırıp birini siler.
 * Yeni bir rol eklendiğinde bu listeye de eklenmelidir.
 */
export const TYPOGRAPHY_ROLES = [
  "display",
  "lead",
  "page-title",
  "section-title",
  "card-title",
  "kpi",
  "body",
  "table",
  "caption",
  "overline",
] as const;

/**
 * Projenin tek `cn` fonksiyonu. `next.config.mjs` içindeki `turbopack.resolveAlias` sayesinde
 * `import { cn } from "cn"` yazan her dosya (shadcn `src/components/ui` dâhil) bunu kullanır.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: [...TYPOGRAPHY_ROLES] }],
    },
  },
});

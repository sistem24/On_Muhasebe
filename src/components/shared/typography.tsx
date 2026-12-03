import type * as React from "react";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * Ortak SaaS tipografi primitifi — Landing, Tenant ve Admin için tek kaynak.
 * Her varyant `globals.css` içindeki bir rol token'ına (`text-<rol>`) bağlıdır; rol boyut, satır yüksekliği,
 * ağırlık ve harf aralığını birlikte getirir. `className` yalnızca yerleşim (margin, flex, truncate) içindir.
 *
 * Görünüş (`variant`) ile belge yapısı (`as`) ayrıdır: kart içindeki bir `h3` de `sectionTitle` görünebilir.
 */
export const textVariants = cva("", {
  variants: {
    variant: {
      /** Yalnız Landing: hero başlığı */
      display: "text-display text-foreground text-balance",
      /** Yalnız Landing: hero altı giriş paragrafı */
      lead: "text-lead text-muted-foreground text-pretty",
      /** Uygulama ekranının tek h1'i (PageHeader kullanır) */
      pageTitle: "text-page-title text-foreground",
      /** h1 altındaki açıklama */
      pageSubtitle: "text-body text-muted-foreground",
      /** Sayfa içi bölüm başlığı */
      sectionTitle: "text-section-title text-foreground",
      /** Kart / panel / modal başlığı */
      cardTitle: "text-card-title text-card-foreground",
      /** Metrik rakamı (KPI) */
      kpi: "text-kpi text-foreground tabular-nums",
      body: "text-body text-foreground",
      muted: "text-body text-muted-foreground",
      table: "text-table text-foreground",
      caption: "text-caption text-muted-foreground",
      /** BÜYÜK HARF grup / tablo üst etiketi */
      overline: "text-overline text-muted-foreground uppercase",
      label: "text-caption text-foreground font-medium",
      mono: "text-table text-foreground font-mono tabular-nums",
    },
  },
  defaultVariants: {
    variant: "body",
  },
});

export type TypographyVariant = NonNullable<VariantProps<typeof textVariants>["variant"]>;

export interface TypographyProps extends React.HTMLAttributes<HTMLElement>, VariantProps<typeof textVariants> {
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div" | "label" | "dt" | "dd";
}

export function Typography({ as: Component = "p", variant, className, ...props }: TypographyProps) {
  return <Component className={cn(textVariants({ variant }), className)} {...props} />;
}

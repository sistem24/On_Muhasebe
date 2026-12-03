import type * as React from "react";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

export const textVariants = cva("font-sans antialiased", {
  variants: {
    variant: {
      display: "text-foreground leading-[1.12] font-bold tracking-tight text-[length:var(--fs-display)]",
      lead: "text-muted-foreground leading-relaxed text-[length:var(--fs-lead)]",
      pageTitle: "text-foreground leading-tight font-semibold tracking-tight text-[length:var(--fs-page-title)]",
      pageSubtitle: "text-muted-foreground leading-normal text-[length:var(--fs-subtitle)]",
      sectionTitle: "text-foreground font-semibold tracking-tight text-[length:var(--fs-section-title)]",
      cardTitle: "text-card-foreground font-medium text-[length:var(--fs-card-title)]",
      body: "text-foreground leading-normal text-[length:var(--fs-body)]",
      muted: "text-muted-foreground leading-normal text-[length:var(--fs-body)]",
      caption: "text-muted-foreground leading-snug text-[length:var(--fs-caption)]",
      label: "text-foreground font-medium text-[length:var(--fs-caption)]",
      mono: "text-foreground font-mono text-[length:var(--fs-table)] tabular-nums",
    },
  },
  defaultVariants: {
    variant: "body",
  },
});

export interface TypographyProps extends React.HTMLAttributes<HTMLElement>, VariantProps<typeof textVariants> {
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div" | "label";
}

/**
 * Ortak SaaS tipografi primitifi. Frontend ve Backend sayfalarında başlık,
 * alt başlık ve gövde metinlerinin tema ve yazı boyutu ölçeğiyle uyumlu kalmasını sağlar.
 */
export function Typography({ as: Component = "p", variant, className, ...props }: TypographyProps) {
  return <Component className={cn(textVariants({ variant }), className)} {...props} />;
}

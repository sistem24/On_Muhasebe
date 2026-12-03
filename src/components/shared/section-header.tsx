import type * as React from "react";

import { Typography } from "@/components/shared/typography";

interface SectionHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Belge yapısındaki seviye; görünüm her zaman `sectionTitle` rolüdür. */
  as?: "h2" | "h3";
}

/**
 * Sayfa içi bölüm başlığı (kart dışı gruplar, form bölümleri, tablo üstü başlıklar).
 */
export function SectionHeader({ title, description, actions, as = "h2" }: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Typography as={as} variant="sectionTitle">
          {title}
        </Typography>
        {description ? (
          <Typography as="p" variant="muted">
            {description}
          </Typography>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

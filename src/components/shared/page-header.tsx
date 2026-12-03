import type * as React from "react";

import { Typography } from "@/components/shared/typography";

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Tüm uygulama ekranlarının (Tenant ve Admin) zorunlu sayfa başlığı: tek h1, açıklama, sağda eylemler.
 * Görünüm Studio Admin şablonundaki sayfa başlığıyla birebir aynıdır (30px ince başlık, 14px soluk açıklama).
 */
export function PageHeader({ title, description, badge, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <Typography as="h1" variant="pageTitle" className="min-w-0 text-balance break-words">
            {title}
          </Typography>
          {badge}
        </div>
        {description ? (
          <Typography as="p" variant="pageSubtitle" className="max-w-3xl">
            {description}
          </Typography>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div> : null}
    </header>
  );
}

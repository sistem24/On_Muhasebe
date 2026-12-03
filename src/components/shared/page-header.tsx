import type * as React from "react";

import { Typography } from "@/components/shared/typography";

interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Tüm yönetim paneli ve modül ekranları için zorunlu standart sayfa başlığı.
 */
export function PageHeader({ title, description, badge, actions }: PageHeaderProps) {
  return (
    <header className="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2.5">
          <Typography as="h1" variant="pageTitle" className="truncate">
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
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

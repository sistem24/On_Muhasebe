import type * as React from "react";

import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Separator } from "@/components/ui/separator";
import { APP_CONFIG } from "@/config/app-config";
import { LEGAL_MODIFIED_TIME, LEGAL_ROUTES } from "@/config/legal";
import { JsonLd } from "@/lib/seo/json-ld";
import { breadcrumbSchema, legalBreadcrumbs, webPageSchema } from "@/lib/seo/structured-data";

export interface LegalSection {
  heading: string;
  body: React.ReactNode;
}

interface LegalDocumentProps {
  title: string;
  description: string;
  /** Sayfanın kök göreli yolu; canonical ve JSON-LD için kullanılır. */
  path: string;
  sections: LegalSection[];
}

const versionDate = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(new Date(LEGAL_MODIFIED_TIME));

/** Yasal metin sayfası: Landing kabuğuyla aynı genişlik ve tipografi rolleri. */
export function LegalDocument({ title, description, path, sections }: LegalDocumentProps) {
  return (
    <main className="bg-background text-foreground min-h-screen">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:gap-8 sm:p-6 md:p-8">
        <header className="flex items-center justify-between gap-4">
          <Link className="text-card-title inline-flex items-center gap-2 tracking-tight" href="/" prefetch={false}>
            <AppLogo className="size-4 shrink-0" />
            <span>{APP_CONFIG.name}</span>
          </Link>
          <nav aria-label="Yasal metinler" className="text-body flex gap-4">
            <Link href="/" className="text-muted-foreground hover:text-foreground">
              Ana sayfa
            </Link>
            <Link href={LEGAL_ROUTES.privacy} className="text-muted-foreground hover:text-foreground">
              Aydınlatma Metni
            </Link>
            <Link href={LEGAL_ROUTES.terms} className="text-muted-foreground hover:text-foreground">
              Kullanım Koşulları
            </Link>
          </nav>
        </header>

        <JsonLd
          data={[
            webPageSchema({ name: title, description, path, modifiedTime: LEGAL_MODIFIED_TIME }),
            breadcrumbSchema(legalBreadcrumbs(title, path)),
          ]}
        />

        <PageHeader title={title} description={description} />
        <Typography variant="caption">Sürüm ve son güncelleme: {versionDate}</Typography>
        <Separator />

        <article className="flex flex-col gap-8">
          {sections.map((section, index) => (
            <section key={section.heading} className="flex flex-col gap-3">
              <SectionHeader title={`${index + 1}. ${section.heading}`} />
              <div className="text-body text-foreground flex flex-col gap-3 [&_li]:ml-5 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5">
                {section.body}
              </div>
            </section>
          ))}
        </article>

        <Separator />
        <Typography variant="caption">{APP_CONFIG.copyright}</Typography>
      </div>
    </main>
  );
}

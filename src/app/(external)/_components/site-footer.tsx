import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { Typography } from "@/components/shared/typography";
import { APP_CONFIG } from "@/config/app-config";
import { SEO, sectionHref } from "@/config/seo";
import { env } from "@/lib/env";

const linkClass =
  "text-body text-muted-foreground hover:text-foreground w-fit rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Landing alt bilgisi: ürün, hesap ve yasal bağlantıları; iletişim adresi tanımlıysa gösterilir. */
export function SiteFooter() {
  return (
    <footer className="border-border/70 border-t">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
        <div className="flex max-w-sm flex-col gap-3">
          <Link
            className="flex w-fit items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            href="/"
            aria-label={`${SEO.shortName} ana sayfa`}
            prefetch={false}
          >
            <AppLogo className="size-5 shrink-0" />
            <span className="text-card-title tracking-tight">{SEO.shortName}</span>
          </Link>
          <Typography as="p" variant="muted">
            {SEO.shortDescription}
          </Typography>
          <Typography as="p" variant="caption">
            {APP_CONFIG.copyright} · v{APP_CONFIG.version}
          </Typography>
        </div>

        <nav aria-label="Ürün" className="flex flex-col gap-3">
          <Typography as="h2" variant="overline">
            Ürün
          </Typography>
          <ul className="flex flex-col gap-2">
            {SEO.sections.map((section) => (
              <li key={section.id}>
                <a className={linkClass} href={sectionHref(section.id)}>
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Hesap" className="flex flex-col gap-3">
          <Typography as="h2" variant="overline">
            Hesap
          </Typography>
          <ul className="flex flex-col gap-2">
            <li>
              <Link className={linkClass} href={SEO.routes.register} prefetch={false}>
                Hesap oluştur
              </Link>
            </li>
            <li>
              <Link className={linkClass} href={SEO.routes.login} prefetch={false}>
                Giriş yap
              </Link>
            </li>
            {env.LEGAL_CONTACT_EMAIL ? (
              <li>
                <a className={linkClass} href={`mailto:${env.LEGAL_CONTACT_EMAIL}`}>
                  {env.LEGAL_CONTACT_EMAIL}
                </a>
              </li>
            ) : null}
          </ul>
        </nav>

        <nav aria-label="Yasal" className="flex flex-col gap-3">
          <Typography as="h2" variant="overline">
            Yasal
          </Typography>
          <ul className="flex flex-col gap-2">
            <li>
              <Link className={linkClass} href={SEO.routes.privacy}>
                KVKK Aydınlatma Metni
              </Link>
            </li>
            <li>
              <Link className={linkClass} href={SEO.routes.terms}>
                Kullanım Koşulları
              </Link>
            </li>
            <li>
              <Link className={linkClass} href={SEO.routes.cookies}>
                Çerez Politikası
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

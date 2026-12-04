import Link from "next/link";

import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { SEO, sectionHref } from "@/config/seo";

import { LandingThemeSwitcher } from "./landing-theme-switcher";

const navLinkClass =
  "text-muted-foreground hover:text-foreground shrink-0 rounded-sm whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Landing üst gezinmesi: bölüm bağlantıları, tema seçici ve hesap eylemleri. */
export function SiteHeader() {
  return (
    <header className="border-border/70 bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          className="focus-visible:ring-ring focus-visible:ring-offset-background flex shrink-0 items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          href="/"
          aria-label={`${SEO.shortName} ana sayfa`}
          prefetch={false}
        >
          <AppLogo className="size-5 shrink-0" />
          <span className="text-card-title tracking-tight">{SEO.shortName}</span>
        </Link>

        <nav aria-label="Ana menü" className="text-body hidden items-center gap-6 lg:flex">
          {SEO.sections.map((section) => (
            <a key={section.id} className={navLinkClass} href={sectionHref(section.id)}>
              {section.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <LandingThemeSwitcher />
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href={SEO.routes.login} prefetch={false}>
              Giriş yap
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={SEO.routes.register} prefetch={false}>
              Hesap oluştur
            </Link>
          </Button>
        </div>
      </div>

      {/* Küçük ekranlarda bölüm bağlantıları yatay kaydırmayla erişilebilir kalır. */}
      <nav
        aria-label="Bölümler"
        className="border-border/60 text-body flex gap-5 overflow-x-auto border-t px-4 py-2 sm:px-6 lg:hidden"
      >
        {SEO.sections.map((section) => (
          <a key={section.id} className={navLinkClass} href={sectionHref(section.id)}>
            {section.label}
          </a>
        ))}
      </nav>
    </header>
  );
}

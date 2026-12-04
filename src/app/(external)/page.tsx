import { SEO } from "@/config/seo";
import { createPageMetadata } from "@/lib/seo/metadata";

import { Audience } from "./_components/audience";
import { Cta } from "./_components/cta";
import { Faq } from "./_components/faq";
import { FeatureGrid } from "./_components/feature-grid";
import { Hero } from "./_components/hero";
import { LandingJsonLd } from "./_components/landing-json-ld";
import { ModuleGrid } from "./_components/module-grid";
import { Pricing } from "./_components/pricing";
import { Security } from "./_components/security";
import { SiteFooter } from "./_components/site-footer";
import { SiteHeader } from "./_components/site-header";
import { Workflow } from "./_components/workflow";
import styles from "./landing.module.css";

export const metadata = createPageMetadata({
  title: SEO.homeTitle,
  absoluteTitle: true,
  description: SEO.description,
  path: "/",
  keywords: SEO.keywords,
});

export default function Home() {
  return (
    <main className={`${styles.landing} bg-background text-foreground min-h-screen`} data-landing-page>
      <a
        className="text-body bg-background text-foreground sr-only rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:ring-2 focus:ring-ring"
        href="#icerik"
      >
        İçeriğe geç
      </a>

      <SiteHeader />

      <div
        id="icerik"
        className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-10 sm:gap-20 sm:px-6 sm:py-14 lg:gap-24"
      >
        <Hero />
        <FeatureGrid />
        <ModuleGrid />
        <Workflow />
        <Security />
        <Audience />
        <Pricing />
        <Faq />
        <Cta />
      </div>

      <SiteFooter />
      <LandingJsonLd />
    </main>
  );
}

import Link from "next/link";

import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SEO } from "@/config/seo";

import { SECURITY_POINTS } from "./landing-content";

/** Çok kiracılı izolasyon, yetki, denetim ve KVKK başlıkları. */
export function Security() {
  return (
    <section id="guvenlik" aria-label="Güvenlik ve KVKK" className="scroll-mt-24">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start lg:gap-12">
        <div className="flex flex-col gap-5">
          <SectionHeader
            title="Firma verisi firma içinde kalır."
            description="Yetki kontrolü yalnızca menüde değil; sayfa, sunucu eylemi ve veritabanı erişiminde birlikte uygulanır."
          />
          <div className="flex flex-col gap-1.5">
            <Link
              className="text-body text-foreground decoration-border hover:decoration-foreground w-fit underline underline-offset-4 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              href={SEO.routes.privacy}
            >
              KVKK Aydınlatma Metni
            </Link>
            <Link
              className="text-body text-foreground decoration-border hover:decoration-foreground w-fit underline underline-offset-4 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              href={SEO.routes.terms}
            >
              Kullanım Koşulları
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {SECURITY_POINTS.map((point) => {
            const Icon = point.icon;

            return (
              <Card key={point.title} className="bg-card/50 h-full">
                <CardHeader className="gap-2">
                  <Icon className="text-muted-foreground size-4" aria-hidden="true" />
                  <Typography as="h3" variant="cardTitle">
                    {point.title}
                  </Typography>
                </CardHeader>
                <CardContent>
                  <Typography as="p" variant="muted">
                    {point.description}
                  </Typography>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

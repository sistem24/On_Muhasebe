import Link from "next/link";

import { ArrowRight, Check } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SEO } from "@/config/seo";

import { AVAILABLE_MODULES, TRUST_POINTS } from "./landing-content";

/** Landing hero: tek h1, ürün vaadi, hesap eylemleri ve modül kapsamı. */
export function Hero() {
  return (
    <section
      aria-label="Tanıtım"
      className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-12"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="text-overline text-muted-foreground uppercase">KOBİ&apos;ler için ön muhasebe</p>
          <PageHeader
            title="Ön muhasebe programınızı, stok ve finans akışınızı tek panelden yönetin."
            description="Cari hesap, stok, fatura, kasa/banka ve raporlamayı bulutta birleştiren çok kiracılı platform. Kuruş hassasiyetli hesaplama, rol bazlı yetki ve denetim kaydıyla."
            titleVariant="display"
            descriptionVariant="lead"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Button asChild size="lg">
            <Link href={SEO.routes.register} prefetch={false}>
              Hesap oluştur
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#ozellikler">Özellikleri keşfedin</a>
          </Button>
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TRUST_POINTS.map((point) => (
            <li key={point} className="text-body text-muted-foreground flex items-center gap-2">
              <Check className="text-success size-4 shrink-0" aria-hidden="true" />
              {point}
            </li>
          ))}
        </ul>
      </div>

      <Card className="bg-card/60">
        <CardHeader>
          <Typography as="p" variant="overline">
            Panel kapsamı
          </Typography>
          <Typography as="h2" variant="cardTitle">
            Tek yerde yönetilen kayıtlar
          </Typography>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {AVAILABLE_MODULES.slice(0, 6).map((module) => (
              <li key={module.name} className="text-body flex items-start gap-2">
                <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{module.name}</span>
              </li>
            ))}
            <li className="text-caption text-muted-foreground pl-6">ve firma ayarlarından açılan diğer modüller</li>
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}

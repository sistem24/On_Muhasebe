import Link from "next/link";

import { Check } from "lucide-react";

import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { SEO } from "@/config/seo";

import { AVAILABLE_MODULES } from "./landing-content";

const PLAN_FEATURES = [
  "Tüm aktif modüller dahil",
  "Sınırsız fatura ve cari kart",
  "Çok kullanıcılı; rol bazlı yetki",
  "Denetim kaydı ve KVKK araçları",
  "PDF ve Excel dışa aktarım",
  "7/24 bulut erişimi",
];

/**
 * Fiyatlandırma bölümü.
 *
 * Planlar henüz duyurulmadı; bu bileşen "yakında" durumunu gösterir.
 * Platform Admin hazır olduğunda planlar buraya bağlanacak.
 */
export function Pricing() {
  return (
    <section id="fiyatlandirma" aria-label="Fiyatlandırma" className="scroll-mt-24">
      <div className="flex flex-col gap-8">
        <SectionHeader
          title="Kullandığınız kadar, ihtiyacınız kadar."
          description="Planlar ve fiyatlar duyurulduğunda burada yayınlanacak. Şimdi hesap oluşturarak tüm modülleri inceleyebilirsiniz."
        />

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* Başlangıç */}
          <Card className="bg-card/50 flex flex-col">
            <CardHeader className="gap-1">
              <Typography as="p" variant="overline">
                Başlangıç
              </Typography>
              <Typography as="h3" variant="sectionTitle">
                Küçük işletme
              </Typography>
              <Typography as="p" variant="muted">
                Cari, stok, fatura ve kasa yönetimi; az kullanıcılı ekipler için.
              </Typography>
            </CardHeader>
            <CardContent className="flex grow flex-col gap-4">
              <div className="flex items-baseline gap-1.5">
                <Typography as="span" variant="kpi">
                  —
                </Typography>
                <Badge variant="secondary">Yakında</Badge>
              </div>
              <ul className="flex flex-col gap-2">
                {PLAN_FEATURES.slice(0, 4).map((f) => (
                  <li key={f} className="text-body flex items-start gap-2">
                    <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {f}
                  </li>
                ))}
                <li className="text-caption text-muted-foreground pl-6">{AVAILABLE_MODULES.length} aktif modül</li>
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild className="w-full" variant="outline">
                <Link href={SEO.routes.register} prefetch={false}>
                  Ücretsiz deneyin
                </Link>
              </Button>
            </CardFooter>
          </Card>

          {/* Profesyonel */}
          <Card className="border-primary/40 bg-card flex flex-col shadow-sm">
            <CardHeader className="gap-1">
              <div className="flex items-center gap-2">
                <Typography as="p" variant="overline">
                  Profesyonel
                </Typography>
                <Badge>Önerilen</Badge>
              </div>
              <Typography as="h3" variant="sectionTitle">
                Büyüyen KOBİ
              </Typography>
              <Typography as="p" variant="muted">
                Tüm modüller, öncelikli destek ve genişletilmiş dışa aktarım.
              </Typography>
            </CardHeader>
            <CardContent className="flex grow flex-col gap-4">
              <div className="flex items-baseline gap-1.5">
                <Typography as="span" variant="kpi">
                  —
                </Typography>
                <Badge variant="secondary">Yakında</Badge>
              </div>
              <ul className="flex flex-col gap-2">
                {PLAN_FEATURES.map((f) => (
                  <li key={f} className="text-body flex items-start gap-2">
                    <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild className="w-full">
                <Link href={SEO.routes.register} prefetch={false}>
                  Ücretsiz deneyin
                </Link>
              </Button>
            </CardFooter>
          </Card>

          {/* Kurumsal */}
          <Card className="bg-muted/30 flex flex-col">
            <CardHeader className="gap-1">
              <Typography as="p" variant="overline">
                Kurumsal
              </Typography>
              <Typography as="h3" variant="sectionTitle">
                Çoklu şirket
              </Typography>
              <Typography as="p" variant="muted">
                Birden fazla firma, özel entegrasyon ve e-Fatura/e-Arşiv desteğiyle.
              </Typography>
            </CardHeader>
            <CardContent className="flex grow flex-col gap-4">
              <div className="flex items-baseline gap-1.5">
                <Typography as="span" variant="kpi">
                  —
                </Typography>
                <Badge variant="outline">Fiyat alın</Badge>
              </div>
              <ul className="flex flex-col gap-2">
                {[...PLAN_FEATURES, "e-Fatura, e-Arşiv, e-İrsaliye adaptörü", "Özel entegrasyon desteği"].map((f) => (
                  <li key={f} className="text-body flex items-start gap-2">
                    <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild className="w-full" variant="outline">
                <Link href={SEO.routes.register} prefetch={false}>
                  İletişime geçin
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </div>

        <Typography as="p" variant="muted" className="text-center">
          Fiyat ve plan ayrıntıları duyurulana kadar tüm planlar deneme olarak açıktır. Sorularınız için{" "}
          <Link href={SEO.routes.register} className="underline underline-offset-4">
            iletişim formunu
          </Link>{" "}
          kullanabilirsiniz.
        </Typography>
      </div>
    </section>
  );
}

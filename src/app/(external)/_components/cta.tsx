import Link from "next/link";

import { ArrowRight } from "lucide-react";

import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SEO } from "@/config/seo";

/** Kapanış çağrısı: hesap oluşturma ve giriş. */
export function Cta() {
  return (
    <section aria-label="Hemen başlayın">
      <Card className="bg-muted/30">
        <CardContent className="flex flex-col items-start gap-5 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex max-w-2xl flex-col gap-1.5">
            <Typography as="h2" variant="sectionTitle">
              Ön muhasebenizi bugün tek panelde toplayın.
            </Typography>
            <Typography as="p" variant="muted">
              Hesap oluşturun, firmanızı tanımlayın ve ilk cari kartınızı açın. Kurulum sihirbazı hazır rolleri sizin
              için oluşturur.
            </Typography>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild size="lg">
              <Link href={SEO.routes.register} prefetch={false}>
                Hesap oluştur
                <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={SEO.routes.login} prefetch={false}>
                Giriş yap
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

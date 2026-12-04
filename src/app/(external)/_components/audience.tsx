import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { AUDIENCES } from "./landing-content";

/** Ön muhasebe ihtiyacının en sık görüldüğü işletme türleri. */
export function Audience() {
  return (
    <section id="kimler-icin" aria-label="Kimler için" className="scroll-mt-24">
      <div className="flex flex-col gap-8">
        <SectionHeader
          title="Farklı işletmeler, aynı finansal disiplin."
          description="Cari ve stok yapısı değişse de temel ihtiyaç aynıdır: doğru bakiye, görünür nakit akışı ve izlenebilir kayıt."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((audience) => {
            const Icon = audience.icon;

            return (
              <Card key={audience.title} className="bg-card/50 h-full">
                <CardHeader className="gap-2">
                  <Icon className="text-muted-foreground size-4" aria-hidden="true" />
                  <Typography as="h3" variant="cardTitle">
                    {audience.title}
                  </Typography>
                </CardHeader>
                <CardContent>
                  <Typography as="p" variant="muted">
                    {audience.description}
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

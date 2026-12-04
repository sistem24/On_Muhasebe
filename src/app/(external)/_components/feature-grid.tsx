import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { FEATURES } from "./landing-content";

/** Muhasebe çekirdeğinin öne çıkan altı yeteneği. */
export function FeatureGrid() {
  return (
    <section id="ozellikler" aria-label="Özellikler" className="scroll-mt-24">
      <div className="flex flex-col gap-8">
        <SectionHeader
          title="Ön muhasebenin zor kısımlarını kurala bağlar."
          description="Para, stok ve cari hareketleri tek bir muhasebe çekirdeğinden geçer; ekranlar yalnızca bu çekirdeğin sonucunu gösterir."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;

            return (
              <Card key={feature.title} className="bg-card/50 h-full">
                <CardHeader className="gap-3">
                  <div className="border-border bg-muted/40 text-foreground flex size-9 items-center justify-center rounded-lg border">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <Typography as="h3" variant="cardTitle">
                    {feature.title}
                  </Typography>
                </CardHeader>
                <CardContent>
                  <Typography as="p" variant="muted">
                    {feature.description}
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

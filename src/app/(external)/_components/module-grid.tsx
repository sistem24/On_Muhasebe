import { Check, Clock } from "lucide-react";

import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { AVAILABLE_MODULES, ROADMAP_MODULES } from "./landing-content";

/** Bugün kullanılabilen modüller ile planlanan modüller ayrı ve dürüst biçimde gösterilir. */
export function ModuleGrid() {
  return (
    <section id="moduller" aria-label="Modüller" className="scroll-mt-24">
      <div className="flex flex-col gap-8">
        <SectionHeader
          title="İhtiyacınız olan modülü açın, gerisini kapalı tutun."
          description="Her firma yalnızca kullandığı modülleri görür. Menü, firma ayarları ve kullanıcı izinleriyle birlikte daralır."
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card className="bg-card/50">
            <CardHeader>
              <Typography as="p" variant="overline">
                Bugün kullanılabilir
              </Typography>
              <Typography as="h3" variant="sectionTitle">
                Muhasebe ve operasyon modülleri
              </Typography>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {AVAILABLE_MODULES.map((module) => (
                  <li key={module.name} className="flex items-start gap-2">
                    <Check className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div className="flex flex-col gap-0.5">
                      <Typography as="span" variant="label">
                        {module.name}
                      </Typography>
                      <Typography as="p" variant="caption">
                        {module.description}
                      </Typography>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-muted/30">
            <CardHeader>
              <div className="text-muted-foreground flex items-center gap-2">
                <Clock className="size-4" aria-hidden="true" />
                <Typography as="p" variant="overline">
                  Yol haritasında
                </Typography>
              </div>
              <Typography as="h3" variant="sectionTitle">
                Sıradaki modüller
              </Typography>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3">
                {ROADMAP_MODULES.map((module) => (
                  <li key={module.name} className="flex flex-col gap-0.5">
                    <Typography as="span" variant="label">
                      {module.name}
                    </Typography>
                    <Typography as="p" variant="caption">
                      {module.description}
                    </Typography>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

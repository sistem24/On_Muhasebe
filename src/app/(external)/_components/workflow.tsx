import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { STEPS } from "./landing-content";

/** Kayıttan ilk kayda üç adımlı kurulum akışı. */
export function Workflow() {
  return (
    <section id="nasil-calisir" aria-label="Nasıl çalışır" className="scroll-mt-24">
      <div className="flex flex-col gap-8">
        <SectionHeader
          title="Üç adımda çalışmaya başlayın."
          description="Kurulum sihirbazı firma bilgilerini alır, hazır rolleri oluşturur ve sizi doğrudan panele geçirir."
        />

        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="bg-card/50 h-full">
                <CardHeader className="gap-3">
                  <Typography as="span" variant="kpi" className="text-muted-foreground/70 tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </Typography>
                  <Typography as="h3" variant="cardTitle">
                    {step.title}
                  </Typography>
                </CardHeader>
                <CardContent>
                  <Typography as="p" variant="muted">
                    {step.description}
                  </Typography>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

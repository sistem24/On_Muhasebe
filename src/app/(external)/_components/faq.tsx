import { Plus } from "lucide-react";

import { SectionHeader } from "@/components/shared/section-header";
import { Typography } from "@/components/shared/typography";

import { FAQ_ITEMS } from "./landing-content";

/**
 * Erişilebilir SSS: `<details>/<summary>` klavye ve ekran okuyucuyla doğal çalışır.
 * Aynı içerik `FAQ_ITEMS` üzerinden FAQPage yapılandırılmış verisine de verilir.
 */
export function Faq() {
  return (
    <section id="sss" aria-label="Sık sorulan sorular" className="scroll-mt-24">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:gap-12">
        <SectionHeader
          title="Sık sorulan sorular"
          description="Kapsam, güvenlik ve e-Belge hakkında en çok merak edilenler."
        />

        <div className="border-border divide-border divide-y border-y">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                <Typography as="h3" variant="cardTitle">
                  {item.question}
                </Typography>
                <Plus
                  className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-45"
                  aria-hidden="true"
                />
              </summary>
              <Typography as="p" variant="muted" className="max-w-2xl pt-2">
                {item.answer}
              </Typography>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

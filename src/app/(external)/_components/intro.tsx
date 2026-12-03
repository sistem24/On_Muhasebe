import Link from "next/link";

import { ArrowUpRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export function Intro() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl leading-snug font-medium tracking-tight text-balance sm:text-3xl" id="hero-title">
          KOBİ&apos;ler için yeni nesil ön muhasebe, üretim, İK ve varlık yönetim platformu.
        </h1>
        <p className="text-muted-foreground text-sm leading-6 sm:text-base">
          Çoklu kiracılı (Multi-Tenant) altyapı, yapay zeka asistanı ve tek merkezden yönetilen tutarlı tasarım sistemi
          ile işletmenizin tüm finansal ve operasyonel süreçlerini yönetin.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 sm:gap-3">
        <Button asChild>
          <Link href="/dashboard/default" prefetch={false}>
            Yönetim Paneline Geç
            <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/auth/v2/login" prefetch={false}>
            Giriş Yap
          </Link>
        </Button>
      </div>
    </div>
  );
}

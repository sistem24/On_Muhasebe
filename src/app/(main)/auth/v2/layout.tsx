import type { ReactNode } from "react";

import { Command } from "lucide-react";
import type { Metadata } from "next";

import { Separator } from "@/components/ui/separator";
import { APP_CONFIG } from "@/config/app-config";
import { PRIVATE_AREA_METADATA } from "@/lib/seo/metadata";

/** Kimlik doğrulama ekranları indekslenmez. */
export const metadata: Metadata = PRIVATE_AREA_METADATA;

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main>
      <div className="grid h-dvh justify-center p-2 lg:grid-cols-2">
        <div className="bg-primary relative order-2 hidden h-full rounded-3xl lg:flex">
          <div className="text-primary-foreground absolute top-10 space-y-1 px-10">
            <Command className="size-10" />
            <p className="text-section-title">{APP_CONFIG.name}</p>
            <p className="text-body opacity-90">Ön Muhasebe, Üretim, İK ve Varlık Yönetimi.</p>
          </div>

          <div className="absolute bottom-10 flex w-full justify-between px-10">
            <div className="text-primary-foreground flex-1 space-y-1">
              <h2 className="text-card-title">Çoklu Kiracı İzolasyonu</h2>
              <p className="text-body opacity-90">
                Her firma kendi kasa, banka, cari, stok ve personel verileriyle güvenle çalışır.
              </p>
            </div>
            <Separator orientation="vertical" className="mx-3 h-auto!" />
            <div className="text-primary-foreground flex-1 space-y-1">
              <h2 className="text-card-title">Anlık Finansal Nabız</h2>
              <p className="text-body opacity-90">
                Fatura, üretim reçetesi ve patron raporlarını tek tutarlı panelden yönetin.
              </p>
            </div>
          </div>
        </div>
        <div className="relative order-1 flex h-full">{children}</div>
      </div>
    </main>
  );
}

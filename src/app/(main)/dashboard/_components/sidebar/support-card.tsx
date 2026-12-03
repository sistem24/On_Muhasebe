import Link from "next/link";

import { Sparkles } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SupportCard() {
  return (
    <Card size="sm" className="overflow-hidden shadow-none group-data-[collapsible=icon]:hidden">
      <CardHeader className="min-w-0 px-4">
        <CardTitle className="text-body flex items-center gap-1.5 truncate">
          <Sparkles className="text-primary size-3.5 shrink-0" />
          <span>Akıllı Asistan & Hızlı Erişim</span>
        </CardTitle>
        <CardDescription className="line-clamp-3">
          Modüller arası hızlı geçiş için{" "}
          <kbd className="bg-muted text-foreground text-caption rounded border px-1 py-0.5">Ctrl+K</kbd> kullanabilir
          veya{" "}
          <Link href="/dashboard/analytics" className="text-foreground hover:underline">
            raporlara
          </Link>{" "}
          göz atabilirsiniz.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex h-dvh flex-col items-center justify-center space-y-2 text-center">
      <h1 className="text-page-title">Sayfa bulunamadı</h1>
      <p className="text-muted-foreground text-body">Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir.</p>
      <Link prefetch={false} replace href="/dashboard/default">
        <Button variant="outline">Kontrol paneline dön</Button>
      </Link>
    </div>
  );
}

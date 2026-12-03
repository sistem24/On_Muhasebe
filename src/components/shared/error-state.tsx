"use client";

import Link from "next/link";

import { RotateCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

interface ErrorStateProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Route segment hata sınırlarının (error.tsx) ortak görünümü. İç hata ayrıntısı kullanıcıya gösterilmez. */
export function ErrorState({ error, reset }: ErrorStateProps) {
  const isDatabase = error.message.includes("Veritabanı");

  return (
    <Empty className="min-h-[60vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <TriangleAlert />
        </EmptyMedia>
        <EmptyTitle>{isDatabase ? "Sunucuya şu an ulaşılamıyor" : "Bir şeyler ters gitti"}</EmptyTitle>
        <EmptyDescription>
          {isDatabase
            ? "Verileriniz güvende; bağlantı geri geldiğinde kaldığınız yerden devam edebilirsiniz."
            : "İşlem tamamlanamadı. Sorun devam ederse destek ekibine aşağıdaki kodu iletin."}
          {error.digest ? <span className="mt-2 block font-mono">Hata kodu: {error.digest}</span> : null}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <Button onClick={reset}>
          <RotateCw />
          Tekrar dene
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard/default">Kontrol paneline dön</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

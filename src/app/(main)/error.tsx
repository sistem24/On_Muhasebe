"use client";

import { ErrorState } from "@/components/shared/error-state";

/** Dashboard layout'u ve onboarding gibi üst seviye segmentlerde oluşan hatalar (ör. veritabanına ulaşılamıyor). */
export default function MainError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <ErrorState error={error} reset={reset} />
    </main>
  );
}

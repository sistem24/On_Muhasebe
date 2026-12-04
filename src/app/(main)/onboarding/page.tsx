import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { AuthPageFrame } from "@/app/(main)/auth/_components/auth-page-frame";
import { APP_CONFIG } from "@/config/app-config";
import { getSessionContext } from "@/lib/tenant-context";

import { OnboardingForm } from "./_components/onboarding-form";

export const metadata: Metadata = {
  title: `Firma Kurulumu | ${APP_CONFIG.name}`,
  description: "Firmanızın unvan, vergi ve iletişim bilgilerini girerek hesabınızı hazırlayın.",
  robots: { index: false, follow: false, nocache: true },
};

export default async function OnboardingPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady) {
    throw new Error("Veritabanına ulaşılamadı.");
  }
  if (!ctx.authenticated || !ctx.user) {
    redirect("/auth/v2/login?next=/onboarding");
  }
  if (ctx.tenant) {
    redirect("/dashboard/default");
  }

  return (
    <AuthPageFrame
      title="Firmanızı kuralım"
      description="Fatura ve belgelerde görünecek bilgileri girin; dilediğiniz zaman ayarlardan değiştirebilirsiniz."
    >
      <OnboardingForm defaultEmail={ctx.user.email} />
    </AuthPageFrame>
  );
}

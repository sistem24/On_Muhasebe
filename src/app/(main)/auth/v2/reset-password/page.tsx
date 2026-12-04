import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

import { AuthPageFrame } from "../../_components/auth-page-frame";
import { ResetPasswordForm } from "../../_components/reset-password-form";

export const metadata: Metadata = {
  title: `Şifre Belirle | ${APP_CONFIG.name}`,
  description: "Hesabınız için yeni bir şifre belirleyin.",
  robots: { index: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string; davet?: string }>;
}) {
  const { token, error, davet } = await searchParams;
  const isInvite = davet === "1";

  return (
    <AuthPageFrame
      title={isInvite ? "Hesabınızı etkinleştirin" : "Yeni şifre belirleyin"}
      description={
        isInvite
          ? "Firmanız sizi OnMuhasebe'ye davet etti. Giriş için bir şifre belirleyin."
          : "Hesabınız için yeni bir şifre belirleyin."
      }
      aside={{ prompt: "Şifrenizi hatırladınız mı?", label: "Giriş Yap", href: "/auth/v2/login" }}
    >
      <ResetPasswordForm token={token ?? null} error={error ?? null} isInvite={isInvite} />
    </AuthPageFrame>
  );
}

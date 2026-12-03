import { Suspense } from "react";

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

import { AuthPageFrame } from "../../_components/auth-page-frame";
import { LoginForm } from "../../_components/login-form";

export const metadata: Metadata = {
  title: `Giriş Yap | ${APP_CONFIG.name}`,
  description: "Firma hesabınıza giriş yaparak ön muhasebe ve operasyon paneline erişin.",
  alternates: {
    canonical: "/auth/v2/login",
  },
};

export default function LoginV2() {
  return (
    <AuthPageFrame
      title="Hesabınıza Giriş Yapın"
      description="Devam etmek için e-posta ve şifrenizi giriniz."
      aside={{ prompt: "Henüz firma hesabınız yok mu?", label: "Kayıt Ol", href: "/auth/v2/register" }}
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthPageFrame>
  );
}

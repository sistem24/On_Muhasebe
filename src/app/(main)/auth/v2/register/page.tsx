import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

import { AuthPageFrame } from "../../_components/auth-page-frame";
import { RegisterForm } from "../../_components/register-form";

export const metadata: Metadata = {
  title: `Firma Kaydı | ${APP_CONFIG.name}`,
  description: "Yeni firma hesabı ve yönetici kullanıcısı oluşturun.",
  alternates: {
    canonical: "/auth/v2/register",
  },
};

export default function RegisterV2() {
  return (
    <AuthPageFrame
      title="Yeni Firma Oluştur"
      description="İşletmenizi dakikalar içinde ön muhasebeye hazır hale getirin."
      aside={{ prompt: "Zaten hesabınız var mı?", label: "Giriş Yap", href: "/auth/v2/login" }}
    >
      <RegisterForm />
    </AuthPageFrame>
  );
}

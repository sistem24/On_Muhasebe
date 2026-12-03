import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

import { AuthPageFrame } from "../../_components/auth-page-frame";
import { ForgotPasswordForm } from "../../_components/forgot-password-form";

export const metadata: Metadata = {
  title: `Şifremi Unuttum | ${APP_CONFIG.name}`,
  description: "Hesabınız için şifre belirleme bağlantısı isteyin.",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthPageFrame
      title="Şifrenizi mi unuttunuz?"
      description="E-posta adresinizi girin, size şifre belirleme bağlantısı gönderelim."
      aside={{ prompt: "Şifrenizi hatırladınız mı?", label: "Giriş Yap", href: "/auth/v2/login" }}
    >
      <ForgotPasswordForm />
    </AuthPageFrame>
  );
}

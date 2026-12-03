import Link from "next/link";

import { Globe } from "lucide-react";
import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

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
    <>
      <div className="mx-auto flex w-full flex-col justify-center space-y-8 sm:w-[360px]">
        <div className="space-y-2 text-center">
          <h1 className="text-page-title font-medium">Hesabınıza Giriş Yapın</h1>
          <p className="text-muted-foreground text-body">Devam etmek için e-posta ve şifrenizi giriniz.</p>
        </div>
        <LoginForm />
      </div>

      <div className="absolute top-5 flex w-full justify-end px-10">
        <div className="text-muted-foreground text-body">
          Henüz firma hesabınız yok mu?{" "}
          <Link prefetch={false} className="text-foreground underline-offset-4 hover:underline" href="register">
            Kayıt Ol
          </Link>
        </div>
      </div>

      <div className="absolute bottom-5 flex w-full justify-between px-10">
        <div className="text-body">{APP_CONFIG.copyright}</div>
        <div className="text-body flex items-center gap-1">
          <Globe className="text-muted-foreground size-4" />
          TR
        </div>
      </div>
    </>
  );
}

import Link from "next/link";

import { Globe } from "lucide-react";
import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";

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
    <>
      <div className="mx-auto flex w-full flex-col justify-center space-y-6 sm:w-[380px]">
        <div className="space-y-2 text-center">
          <h1 className="text-page-title font-medium">Yeni Firma Oluştur</h1>
          <p className="text-muted-foreground text-body">
            İşletmenizi dakikalar içinde ön muhasebeye hazır hale getirin.
          </p>
        </div>
        <RegisterForm />
      </div>

      <div className="absolute top-5 flex w-full justify-end px-10">
        <div className="text-muted-foreground text-body">
          Zaten hesabınız var mı?{" "}
          <Link prefetch={false} className="text-foreground underline-offset-4 hover:underline" href="login">
            Giriş Yap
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

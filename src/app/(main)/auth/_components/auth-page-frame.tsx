import type * as React from "react";

import Link from "next/link";

import { Globe } from "lucide-react";

import { Typography } from "@/components/shared/typography";
import { APP_CONFIG } from "@/config/app-config";

interface AuthPageFrameProps {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
  /** Sağ üstteki yardımcı bağlantı (ör. "Hesabınız yok mu? Kayıt Ol"). */
  aside?: { prompt: string; label: string; href: string };
}

/** Giriş, kayıt, şifre ve firma kurulumu ekranlarının ortak iskeleti (Studio Admin auth v2 düzeni). */
export function AuthPageFrame({ title, description, children, aside }: AuthPageFrameProps) {
  return (
    <>
      <div className="mx-auto flex w-full flex-col justify-center space-y-8 px-4 sm:w-[360px] sm:px-0">
        <div className="space-y-2 text-center">
          <Typography as="h1" variant="pageTitle" className="font-medium">
            {title}
          </Typography>
          <Typography variant="muted">{description}</Typography>
        </div>
        {children}
      </div>

      {aside ? (
        <div className="absolute top-5 flex w-full justify-end px-10">
          <div className="text-muted-foreground text-body">
            {aside.prompt}{" "}
            <Link prefetch={false} className="text-foreground underline-offset-4 hover:underline" href={aside.href}>
              {aside.label}
            </Link>
          </div>
        </div>
      ) : null}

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

import Link from "next/link";

import { Lock } from "lucide-react";
import type { Metadata } from "next";

import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Yetkisiz Erişim",
  robots: {
    index: false,
    follow: false,
  },
};

export default function UnauthorizedPage() {
  return (
    <div className="bg-background flex min-h-dvh flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-md space-y-4 text-center">
        <Lock className="text-primary mx-auto size-12" />
        <Typography as="h1" variant="pageTitle">
          Yetkisiz Erişim
        </Typography>
        <Typography variant="muted">
          Bu modülü veya işlemi görüntülemek için gerekli yetkiniz bulunmamaktadır. Yetki talebi için firma yöneticiniz
          ile iletişime geçin.
        </Typography>
        <div className="pt-2">
          <Button asChild>
            <Link href="/dashboard/default" prefetch={false}>
              Kontrol Paneline Dön
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

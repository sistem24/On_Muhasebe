"use client";

import { useState, useTransition } from "react";

import Link from "next/link";

import { Download, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { LEGAL_ROUTES, LEGAL_VERSION } from "@/config/legal";

import { requestAccountDeletionAction } from "./actions";

interface PrivacyCardProps {
  legalAcceptedAt: string | null;
  legalVersion: string | null;
}

export function PrivacyCard({ legalAcceptedAt, legalVersion }: PrivacyCardProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const upToDate = legalVersion === LEGAL_VERSION;

  function onSubmit() {
    startTransition(async () => {
      const res = await requestAccountDeletionAction({ reason: reason.trim() || undefined });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.forwarded
          ? "Silme talebiniz veri sorumlusuna iletildi; en geç 30 gün içinde yanıtlanacak."
          : "Silme talebiniz kaydedildi; en geç 30 gün içinde yanıtlanacak.",
      );
      setReason("");
      setOpen(false);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Kişisel Verilerim</CardTitle>
        <CardDescription>
          KVKK kapsamındaki haklarınız. Ayrıntılar için{" "}
          <Link href={LEGAL_ROUTES.privacy} target="_blank" className="text-foreground underline underline-offset-4">
            Aydınlatma Metni
          </Link>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="text-muted-foreground size-4" aria-hidden="true" />
          <Typography variant="muted">
            {legalAcceptedAt
              ? `Yasal metinler ${legalAcceptedAt} tarihinde onaylandı (sürüm ${legalVersion}).`
              : "Yasal metin onayı kaydı bulunmuyor."}
          </Typography>
          {legalAcceptedAt && !upToDate ? <StatusBadge label="Metinler güncellendi" tone="warning" /> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href="/api/account/export" download>
              <Download className="size-4" />
              Verilerimi indir (.json)
            </a>
          </Button>
          <Button variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
            <Trash2 className="size-4" />
            Hesap silme talebi
          </Button>
        </div>
        <Typography variant="caption">
          Döküm; profil, oturum ve işlem geçmişinizi içerir. Firmanızın muhasebe kayıtları firma yöneticisinin
          yedeğindedir.
        </Typography>
      </CardContent>

      <AlertDialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hesap silme talebi</AlertDialogTitle>
            <AlertDialogDescription>
              Talebiniz kaydedilir ve veri sorumlusuna iletilir. Hesabınız hemen silinmez: firmanızın yasal saklama
              yükümlülüğü olan muhasebe kayıtları korunur; kişisel verileriniz inceleme sonrası silinir ya da anonim
              hâle getirilir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="privacy-reason">Açıklama (isteğe bağlı)</FieldLabel>
            <Textarea
              id="privacy-reason"
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
            <FieldDescription>{reason.length.toLocaleString("tr-TR")} / 1.000</FieldDescription>
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Vazgeç</AlertDialogCancel>
            <Button variant="destructive" onClick={onSubmit} disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Talebi gönder
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

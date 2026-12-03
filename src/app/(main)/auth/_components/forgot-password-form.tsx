"use client";

import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

import { FormTextField } from "./form-text-field";

const formSchema = z.object({
  email: z.email({ message: "Geçerli bir e-posta adresi giriniz." }),
});

export function ForgotPasswordForm() {
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(data: z.infer<typeof formSchema>) {
    setSubmitting(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: data.email,
        redirectTo: "/auth/v2/reset-password",
      });
      if (result.error) {
        toast.error(authErrorMessage(result.error, "Bağlantı gönderilemedi."));
        return;
      }
      // Hesap var olsa da olmasa da aynı yanıt: e-posta adreslerinin sistemde olup olmadığı sızdırılmaz.
      setSentTo(data.email);
    } catch {
      toast.error("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sentTo) {
    return (
      <Alert>
        <MailCheck />
        <AlertTitle>E-postanızı kontrol edin</AlertTitle>
        <AlertDescription>
          {sentTo} adresi kayıtlıysa şifre belirleme bağlantısı gönderildi. Bağlantı 1 saat geçerlidir.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FieldGroup>
        <FormTextField
          control={form.control}
          name="email"
          id="forgot-email"
          label="E-Posta Adresi"
          type="email"
          placeholder="ornek@firma.com"
          autoComplete="email"
        />
      </FieldGroup>
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Bağlantı Gönder
      </Button>
    </form>
  );
}

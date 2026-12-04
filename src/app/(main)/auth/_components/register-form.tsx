"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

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
import { LegalAcceptanceField, legalAcceptanceFetchOptions, legalAcceptanceSchema } from "./legal-acceptance-field";
import { PENDING_COMPANY_KEY } from "./pending-company";

const formSchema = z
  .object({
    companyName: z.string().trim().min(2, { message: "Firma adı en az 2 karakter olmalıdır." }),
    name: z.string().trim().min(2, { message: "Ad soyad en az 2 karakter olmalıdır." }),
    email: z.email({ message: "Geçerli bir e-posta adresi giriniz." }),
    password: z.string().min(8, { message: "Şifre en az 8 karakter olmalıdır." }).max(128),
    confirmPassword: z.string(),
    legalAccepted: legalAcceptanceSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmPassword"],
  });

type RegisterValues = z.infer<typeof formSchema>;

export function RegisterForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [pendingVerification, setPendingVerification] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      companyName: "",
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      legalAccepted: false,
    },
  });

  async function onSubmit(data: RegisterValues) {
    setSubmitting(true);
    try {
      // Firma adı, e-posta doğrulamasından sonra kurulum sihirbazında hazır gelsin.
      window.localStorage.setItem(PENDING_COMPANY_KEY, data.companyName);

      const signUp = await authClient.signUp.email({
        name: data.name,
        email: data.email,
        password: data.password,
        callbackURL: "/onboarding",
        fetchOptions: legalAcceptanceFetchOptions,
      });

      if (signUp.error) {
        toast.error(authErrorMessage(signUp.error, "Kayıt işlemi başarısız oldu."));
        return;
      }

      if (!signUp.data?.token) {
        // E-posta doğrulaması gerekiyor: oturum doğrulamadan sonra açılır.
        setPendingVerification(data.email);
        return;
      }

      router.push("/onboarding");
      router.refresh();
    } catch {
      toast.error("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  }

  if (pendingVerification) {
    return (
      <Alert>
        <MailCheck />
        <AlertTitle>Son bir adım: e-postanızı doğrulayın</AlertTitle>
        <AlertDescription>
          {pendingVerification} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladığınızda firma kurulumuna
          yönlendirileceksiniz.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FieldGroup className="gap-3.5">
        <FormTextField
          control={form.control}
          name="companyName"
          id="register-company"
          label="Firma / İşletme Adı"
          placeholder="Örn: Anadolu Makine A.Ş."
          autoComplete="organization"
        />
        <FormTextField
          control={form.control}
          name="name"
          id="register-name"
          label="Ad Soyad"
          placeholder="Adınız Soyadınız"
          autoComplete="name"
        />
        <FormTextField
          control={form.control}
          name="email"
          id="register-email"
          label="E-Posta Adresi"
          type="email"
          placeholder="ornek@firma.com"
          autoComplete="email"
        />
        <FormTextField
          control={form.control}
          name="password"
          id="register-password"
          label="Şifre"
          type="password"
          placeholder="En az 8 karakter"
          autoComplete="new-password"
        />
        <FormTextField
          control={form.control}
          name="confirmPassword"
          id="register-confirm-password"
          label="Şifre Tekrarı"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
        />
        <LegalAcceptanceField control={form.control} name="legalAccepted" id="register-legal" />
      </FieldGroup>
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Hesap Oluştur
      </Button>
    </form>
  );
}

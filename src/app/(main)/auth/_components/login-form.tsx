"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailWarning } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldGroup, FieldLabel } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, safeInternalPath } from "@/lib/auth-errors";

import { FormTextField } from "./form-text-field";

const formSchema = z.object({
  email: z.email({ message: "Geçerli bir e-posta adresi giriniz." }),
  password: z.string().min(1, { message: "Şifrenizi giriniz." }),
  remember: z.boolean(),
});

type LoginValues = z.infer<typeof formSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "", password: "", remember: true },
  });

  async function onSubmit(data: LoginValues) {
    setSubmitting(true);
    setUnverifiedEmail(null);
    try {
      const result = await authClient.signIn.email({
        email: data.email,
        password: data.password,
        rememberMe: data.remember,
      });

      if (result.error) {
        if (result.error.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(data.email);
          return;
        }
        toast.error(authErrorMessage(result.error, "Giriş yapılamadı."));
        return;
      }

      router.push(safeInternalPath(searchParams.get("next")));
      router.refresh();
    } catch {
      toast.error("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    if (!unverifiedEmail) return;
    setResending(true);
    const result = await authClient.sendVerificationEmail({ email: unverifiedEmail, callbackURL: "/onboarding" });
    setResending(false);
    if (result.error) {
      toast.error(authErrorMessage(result.error, "Doğrulama e-postası gönderilemedi."));
      return;
    }
    toast.success("Doğrulama bağlantısı e-posta adresinize yeniden gönderildi.");
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {unverifiedEmail ? (
        <Alert>
          <MailWarning />
          <AlertTitle>E-posta adresinizi doğrulayın</AlertTitle>
          <AlertDescription>
            <p>{unverifiedEmail} adresine gönderdiğimiz bağlantıya tıklayarak hesabınızı etkinleştirin.</p>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              disabled={resending}
              onClick={resendVerification}
            >
              {resending ? <Loader2 className="size-4 animate-spin" /> : null}
              Bağlantıyı yeniden gönder
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup className="gap-4">
        <FormTextField
          control={form.control}
          name="email"
          id="login-email"
          label="E-Posta Adresi"
          type="email"
          placeholder="ornek@firma.com"
          autoComplete="email"
        />
        <FormTextField
          control={form.control}
          name="password"
          id="login-password"
          label="Şifre"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
        />
        <div className="flex items-center justify-between gap-3">
          <Controller
            control={form.control}
            name="remember"
            render={({ field }) => (
              <Field orientation="horizontal" className="w-auto">
                <Checkbox
                  id="login-remember"
                  name={field.name}
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                />
                <FieldContent>
                  <FieldLabel htmlFor="login-remember" className="font-normal">
                    Oturumu açık tut
                  </FieldLabel>
                </FieldContent>
              </Field>
            )}
          />
          <Link
            prefetch={false}
            href="/auth/v2/forgot-password"
            className="text-body text-muted-foreground hover:text-foreground shrink-0 underline-offset-4 hover:underline"
          >
            Şifremi unuttum
          </Link>
        </div>
      </FieldGroup>
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Giriş Yap
      </Button>
    </form>
  );
}

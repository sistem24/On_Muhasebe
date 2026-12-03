"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, TriangleAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

import { FormTextField } from "./form-text-field";

const formSchema = z
  .object({
    password: z.string().min(8, { message: "Şifre en az 8 karakter olmalıdır." }).max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmPassword"],
  });

interface ResetPasswordFormProps {
  token: string | null;
  /** Better Auth geri çağrısının döndürdüğü hata (ör. INVALID_TOKEN). */
  error: string | null;
}

export function ResetPasswordForm({ token, error }: ResetPasswordFormProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  if (!token || error) {
    return (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Bağlantı geçersiz</AlertTitle>
        <AlertDescription>
          <p>{authErrorMessage({ code: error ?? "INVALID_TOKEN" })}</p>
          <Link href="/auth/v2/forgot-password" className="text-foreground underline underline-offset-4">
            Yeni bağlantı iste
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  async function onSubmit(data: z.infer<typeof formSchema>) {
    if (!token) return;
    setSubmitting(true);
    try {
      const result = await authClient.resetPassword({ newPassword: data.password, token });
      if (result.error) {
        toast.error(authErrorMessage(result.error, "Şifre belirlenemedi."));
        return;
      }
      toast.success("Şifreniz kaydedildi. Yeni şifrenizle giriş yapabilirsiniz.");
      router.push("/auth/v2/login");
    } catch {
      toast.error("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FieldGroup className="gap-3.5">
        <FormTextField
          control={form.control}
          name="password"
          id="reset-password"
          label="Yeni Şifre"
          type="password"
          placeholder="En az 8 karakter"
          autoComplete="new-password"
        />
        <FormTextField
          control={form.control}
          name="confirmPassword"
          id="reset-confirm-password"
          label="Yeni Şifre Tekrarı"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
        />
      </FieldGroup>
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Şifremi Kaydet
      </Button>
    </form>
  );
}

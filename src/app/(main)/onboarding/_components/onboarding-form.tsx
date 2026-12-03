"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormTextField } from "@/app/(main)/auth/_components/form-text-field";
import { PENDING_COMPANY_KEY } from "@/app/(main)/auth/_components/pending-company";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { type OnboardingInput, onboardingSchema } from "@/lib/validation/onboarding";

export function OnboardingForm({ defaultEmail }: { defaultEmail: string }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      companyName: "",
      taxOffice: "",
      taxNumber: "",
      phone: "",
      email: defaultEmail,
      address: "",
      baseCurrency: "TRY",
    },
  });

  useEffect(() => {
    const pending = window.localStorage.getItem(PENDING_COMPANY_KEY);
    if (pending && !form.getValues("companyName")) {
      form.setValue("companyName", pending);
    }
  }, [form]);

  async function onSubmit(data: OnboardingInput) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/onboarding/tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Firma kurulumu tamamlanamadı.");
        return;
      }
      window.localStorage.removeItem(PENDING_COMPANY_KEY);
      toast.success("Firmanız hazır. Kontrol paneline yönlendiriliyorsunuz.");
      router.push("/dashboard/default");
      router.refresh();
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
          name="companyName"
          id="onboarding-company"
          label="Firma Unvanı"
          placeholder="Örn: Anadolu Makine San. ve Tic. A.Ş."
          autoComplete="organization"
        />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormTextField
            control={form.control}
            name="taxOffice"
            id="onboarding-tax-office"
            label="Vergi Dairesi"
            placeholder="Örn: Kadıköy"
          />
          <FormTextField
            control={form.control}
            name="taxNumber"
            id="onboarding-tax-number"
            label="VKN / TCKN"
            placeholder="10 veya 11 hane"
            inputMode="numeric"
          />
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormTextField
            control={form.control}
            name="phone"
            id="onboarding-phone"
            label="Telefon"
            type="tel"
            placeholder="0 (5xx) xxx xx xx"
            autoComplete="tel"
          />
          <Controller
            control={form.control}
            name="baseCurrency"
            render={({ field, fieldState }) => (
              <Field className="gap-1.5" data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="onboarding-currency">Ana Para Birimi</FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="onboarding-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRY">TRY — Türk Lirası</SelectItem>
                    <SelectItem value="USD">USD — ABD Doları</SelectItem>
                    <SelectItem value="EUR">EUR — Euro</SelectItem>
                  </SelectContent>
                </Select>
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
        </div>
        <FormTextField
          control={form.control}
          name="email"
          id="onboarding-email"
          label="Firma E-Postası"
          type="email"
          placeholder="muhasebe@firma.com"
          autoComplete="email"
        />
        <Controller
          control={form.control}
          name="address"
          render={({ field, fieldState }) => (
            <Field className="gap-1.5" data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="onboarding-address">Adres</FieldLabel>
              <Textarea
                {...field}
                id="onboarding-address"
                rows={2}
                placeholder="Fatura adresi"
                autoComplete="street-address"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
        Firmamı Kur
      </Button>
    </form>
  );
}

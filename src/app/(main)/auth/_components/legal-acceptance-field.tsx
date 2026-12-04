"use client";

import Link from "next/link";

import { type Control, Controller, type FieldPath, type FieldValues } from "react-hook-form";
import { z } from "zod";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import { LEGAL_ACCEPT_HEADER, LEGAL_ROUTES, LEGAL_VERSION } from "@/config/legal";

/** Formlarda zorunlu onay alanı şeması */
export const legalAcceptanceSchema = z.boolean().refine((v) => v, {
  message: "Devam etmek için metinleri okuduğunuzu onaylayın.",
});

/** Better Auth isteklerine eklenen onay başlığı (sunucu hooks.before'da denetler). */
export const legalAcceptanceFetchOptions = { headers: { [LEGAL_ACCEPT_HEADER]: LEGAL_VERSION } };

interface LegalAcceptanceFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  id: string;
}

export function LegalAcceptanceField<T extends FieldValues>({ control, name, id }: LegalAcceptanceFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field orientation="horizontal" data-invalid={fieldState.invalid}>
          <Checkbox
            id={id}
            checked={field.value === true}
            onCheckedChange={(checked) => field.onChange(checked === true)}
            onBlur={field.onBlur}
            aria-invalid={fieldState.invalid}
            aria-describedby={fieldState.invalid ? `${id}-error` : undefined}
          />
          <FieldContent>
            <FieldLabel htmlFor={id} className="text-body font-normal">
              <span>
                <Link
                  href={LEGAL_ROUTES.terms}
                  target="_blank"
                  className="text-foreground underline underline-offset-4"
                >
                  Kullanım Koşulları
                </Link>{" "}
                ve{" "}
                <Link
                  href={LEGAL_ROUTES.privacy}
                  target="_blank"
                  className="text-foreground underline underline-offset-4"
                >
                  KVKK Aydınlatma Metni
                </Link>
                'ni okudum, kabul ediyorum.
              </span>
            </FieldLabel>
            {fieldState.invalid ? <FieldError id={`${id}-error`} errors={[fieldState.error]} /> : null}
          </FieldContent>
        </Field>
      )}
    />
  );
}

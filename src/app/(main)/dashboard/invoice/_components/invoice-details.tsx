import * as React from "react";

import { format, parseISO } from "date-fns";
import { tr } from "date-fns/locale";
import { CalendarIcon, Hash } from "lucide-react";
import { Controller, useFormContext, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { type InvoiceFormValues, needsExternalNumber } from "./data";

const dateFields: Array<{
  id: string;
  label: string;
  name: "issuedDate" | "paymentDueDate";
}> = [
  {
    id: "issued-date",
    label: "Düzenleme Tarihi",
    name: "issuedDate",
  },
  {
    id: "payment-due-date",
    label: "Vade Tarihi",
    name: "paymentDueDate",
  },
];

export function InvoiceDetails() {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<InvoiceFormValues>();
  const invoiceType = useWatch({ control, name: "invoiceType" }) ?? "SALES";

  return (
    <section className="flex flex-col gap-3">
      <FieldGroup>
        <div className="grid gap-3 md:grid-cols-[1.3fr_1fr_0.7fr]">
          {needsExternalNumber(invoiceType) ? (
            <Field className="gap-1" data-invalid={Boolean(errors.referenceNumber) || undefined}>
              <FieldLabel className="text-caption" htmlFor="reference-number">
                Belge No (karşı tarafın)
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="reference-number"
                  placeholder="Örn: ABC2026000000123"
                  aria-invalid={Boolean(errors.referenceNumber)}
                  {...register("referenceNumber")}
                />
                <InputGroupAddon align="inline-end">
                  <Hash />
                </InputGroupAddon>
              </InputGroup>
              {errors.referenceNumber?.message ? (
                <p className="text-destructive text-caption">{errors.referenceNumber.message}</p>
              ) : null}
            </Field>
          ) : (
            <Field className="gap-1">
              <FieldLabel className="text-caption">Fatura No</FieldLabel>
              <p className="text-muted-foreground text-body flex h-9 items-center rounded-md border border-dashed px-3">
                Kayıtta seriden otomatik verilir
              </p>
            </Field>
          )}
          <Controller
            control={control}
            name="invoiceType"
            render={({ field }) => (
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="invoice-type">
                  Fatura Türü
                </FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="invoice-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="SALES">Satış Faturası</SelectItem>
                      <SelectItem value="PURCHASE">Alış Faturası</SelectItem>
                      <SelectItem value="SALES_RETURN">Satış İade</SelectItem>
                      <SelectItem value="PURCHASE_RETURN">Alış İade</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}
          />

          <Controller
            control={control}
            name="currency"
            render={({ field }) => (
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="invoice-currency">
                  Para Birimi
                </FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="invoice-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="TRY">TRY (₺)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {dateFields.map((dateField) => (
            <Controller
              key={dateField.name}
              control={control}
              name={dateField.name}
              render={({ field }) => (
                <Field className="gap-1">
                  <FieldLabel className="text-caption" htmlFor={dateField.id}>
                    {dateField.label}
                  </FieldLabel>
                  <DatePicker id={dateField.id} value={field.value} onChange={field.onChange} />
                </Field>
              )}
            />
          ))}
        </div>
      </FieldGroup>
    </section>
  );
}

function DatePicker({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const date = parseDateValue(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          data-empty={!date}
          className="data-[empty=true]:text-muted-foreground w-full justify-between text-left font-normal"
        >
          {date ? format(date, "d MMMM yyyy", { locale: tr }) : <span>Tarih seçin</span>}
          <CalendarIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Calendar
          className="w-full"
          mode="single"
          selected={date}
          onSelect={(selectedDate) => {
            if (!selectedDate) return;

            onChange(format(selectedDate, "yyyy-MM-dd"));
            setOpen(false);
          }}
          defaultMonth={date}
        />
      </PopoverContent>
    </Popover>
  );
}

function parseDateValue(value: string) {
  const date = parseISO(value);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

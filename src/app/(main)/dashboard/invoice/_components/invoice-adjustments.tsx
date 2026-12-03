import { useFormContext, useWatch } from "react-hook-form";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

import { formatInvoiceMoney, getTotalsView, type InvoiceCurrency, type InvoiceFormValues } from "./data";

/** Döviz kuru ve canlı toplam özeti (KDV oranı/tevkifat dökümüyle). */
export function InvoiceAdjustments() {
  const { control, register } = useFormContext<InvoiceFormValues>();
  const currency = (useWatch({ control, name: "currency" }) ?? "TRY") as InvoiceCurrency;
  const items = useWatch({ control, name: "items" }) ?? [];
  const exchangeRate = useWatch({ control, name: "exchangeRate" });
  const totals = getTotalsView({ items });
  const tryEquivalent = currency !== "TRY" && exchangeRate > 0 ? totals.payableTotal * exchangeRate : null;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-card-title">Toplamlar</h2>

      {currency !== "TRY" ? (
        <Field className="gap-1 sm:max-w-64">
          <FieldLabel className="text-caption" htmlFor="exchange-rate">
            Döviz Kuru (1 {currency} = ? TRY)
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              id="exchange-rate"
              type="number"
              min="0"
              step="0.0001"
              className="tabular-nums"
              {...register("exchangeRate", { valueAsNumber: true })}
            />
            <InputGroupAddon align="inline-end">TRY</InputGroupAddon>
          </InputGroup>
          <FieldDescription>TL carilere kurla çevrilerek işlenir.</FieldDescription>
        </Field>
      ) : null}

      <dl className="text-body grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 tabular-nums">
        <dt className="text-muted-foreground">Ara Toplam</dt>
        <dd className="text-right">{formatInvoiceMoney(totals.subtotal, currency)}</dd>
        {totals.discountTotal > 0 ? (
          <>
            <dt className="text-muted-foreground">İskonto</dt>
            <dd className="text-right">−{formatInvoiceMoney(totals.discountTotal, currency)}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">KDV Matrahı</dt>
        <dd className="text-right">{formatInvoiceMoney(totals.netTotal, currency)}</dd>
        {totals.vatBreakdown.map((row) => (
          <div key={row.rate} className="contents">
            <dt className="text-muted-foreground">KDV %{row.rate}</dt>
            <dd className="text-right">{formatInvoiceMoney(row.vat, currency)}</dd>
          </div>
        ))}
        <dt className="font-medium">Genel Toplam</dt>
        <dd className="text-right font-medium">{formatInvoiceMoney(totals.grandTotal, currency)}</dd>
        {totals.withholdingTotal > 0 ? (
          <>
            <dt className="text-muted-foreground">Tevkif Edilen KDV</dt>
            <dd className="text-right">−{formatInvoiceMoney(totals.withholdingTotal, currency)}</dd>
            <dt className="font-medium">Ödenecek Tutar</dt>
            <dd className="text-right font-medium">{formatInvoiceMoney(totals.payableTotal, currency)}</dd>
          </>
        ) : null}
        {tryEquivalent !== null ? (
          <>
            <dt className="text-muted-foreground">TL Karşılığı</dt>
            <dd className="text-right">{formatInvoiceMoney(tryEquivalent, "TRY")}</dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}

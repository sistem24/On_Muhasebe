"use client";

import { useFormContext } from "react-hook-form";

import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

import { ClientSelector } from "./client-selector";
import type { InvoiceBankOption, InvoiceFormValues, InvoiceProductOption, InvoiceToDetails } from "./data";
import { InvoiceAdjustments } from "./invoice-adjustments";
import { InvoiceDetails } from "./invoice-details";
import { InvoiceItems } from "./invoice-items";

interface InvoiceFormProps {
  dbReady: boolean;
  clients: InvoiceToDetails[];
  products: InvoiceProductOption[];
  bankAccounts: InvoiceBankOption[];
  onClientCreated: (client: InvoiceToDetails) => void;
}

export function InvoiceForm({ dbReady, clients, products, bankAccounts, onClientCreated }: InvoiceFormProps) {
  const { register, setValue } = useFormContext<InvoiceFormValues>();

  return (
    <div className="bg-card flex flex-col gap-4 rounded-xl border p-4">
      <Tabs defaultValue="invoice" className="w-full">
        <TabsList className="w-full">
          <TabsTrigger value="invoice">Fatura</TabsTrigger>
          <TabsTrigger value="payment">Ödeme</TabsTrigger>
          <TabsTrigger value="business">İşletme</TabsTrigger>
        </TabsList>

        <TabsContent value="invoice" className="mt-4 flex flex-col gap-4">
          <InvoiceDetails />

          <Separator />

          <ClientSelector dbReady={dbReady} clients={clients} onClientCreated={onClientCreated} />

          <Separator />

          <InvoiceItems products={products} />

          <Separator />

          <InvoiceAdjustments />
        </TabsContent>

        <TabsContent value="payment" className="mt-4 flex flex-col gap-4">
          <FieldGroup>
            {bankAccounts.length > 0 ? (
              <Field className="gap-1">
                <FieldLabel className="text-caption">Kayıtlı Banka Hesabından Doldur</FieldLabel>
                <Select
                  onValueChange={(bankId) => {
                    const bank = bankAccounts.find((b) => b.id === bankId);
                    if (!bank) return;
                    setValue(
                      "from.paymentAccountName",
                      bank.branch ? `${bank.bankName} (${bank.branch})` : bank.bankName,
                    );
                    setValue("from.routingNumber", bank.iban || bank.accountNumber || "");
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Firma banka hesabı seçin (opsiyonel)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {bankAccounts.map((bank) => (
                        <SelectItem key={bank.id} value={bank.id}>
                          {bank.bankName} ({bank.currency}) {bank.iban ? `— ${bank.iban}` : ""}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="payment-account-name">
                  Ödeme / Banka Hesabı Adı
                </FieldLabel>
                <Input id="payment-account-name" {...register("from.paymentAccountName")} />
              </Field>

              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="payment-iban">
                  IBAN / Hesap No
                </FieldLabel>
                <Input id="payment-iban" {...register("from.routingNumber")} />
              </Field>
            </div>

            <Field className="gap-1">
              <FieldLabel className="text-caption" htmlFor="invoice-notes">
                Fatura / Ödeme Notu
              </FieldLabel>
              <Textarea
                id="invoice-notes"
                rows={4}
                placeholder="Ödeme şartları, sevkiyat veya vade notları..."
                {...register("notes")}
              />
            </Field>
          </FieldGroup>
        </TabsContent>

        <TabsContent value="business" className="mt-4 flex flex-col gap-4">
          <FieldGroup>
            <div className="grid gap-4 md:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-name">
                  İşletme Unvanı
                </FieldLabel>
                <Input id="from-name" {...register("from.name")} />
              </Field>
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-tax">
                  Vergi Dairesi / VKN
                </FieldLabel>
                <Input id="from-tax" {...register("from.taxId")} />
              </Field>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-addr-1">
                  Adres Satırı 1
                </FieldLabel>
                <Input id="from-addr-1" {...register("from.addressLines.0")} />
              </Field>
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-addr-2">
                  Adres Satırı 2 (İlçe / İl)
                </FieldLabel>
                <Input id="from-addr-2" {...register("from.addressLines.1")} />
              </Field>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-email">
                  E-Posta
                </FieldLabel>
                <Input id="from-email" {...register("from.email")} />
              </Field>
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-phone">
                  Telefon
                </FieldLabel>
                <Input id="from-phone" {...register("from.phone")} />
              </Field>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-website">
                  Web Sitesi
                </FieldLabel>
                <Input id="from-website" {...register("from.website")} />
              </Field>
              <Field className="gap-1">
                <FieldLabel className="text-caption" htmlFor="from-issuer">
                  Düzenleyen Yetkili
                </FieldLabel>
                <Input id="from-issuer" {...register("from.issuerName")} />
              </Field>
            </div>
          </FieldGroup>
        </TabsContent>
      </Tabs>
    </div>
  );
}

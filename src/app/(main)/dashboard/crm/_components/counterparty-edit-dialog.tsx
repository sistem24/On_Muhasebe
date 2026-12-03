"use client";

import { useEffect, useState, useTransition } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import { updateCounterpartyAction } from "./actions";
import type { CounterpartyRow } from "./crm-workspace";

type Draft = Omit<CounterpartyRow, "id" | "code" | "balance">;

function toDraft(cp: CounterpartyRow): Draft {
  return {
    name: cp.name,
    type: cp.type,
    currency: cp.currency,
    taxOffice: cp.taxOffice,
    taxNumber: cp.taxNumber,
    email: cp.email,
    phone: cp.phone,
    address: cp.address,
    isActive: cp.isActive,
  };
}

export function CounterpartyEditDialog({
  counterparty,
  onClose,
}: {
  counterparty: CounterpartyRow | null;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setDraft(counterparty ? toDraft(counterparty) : null);
  }, [counterparty]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!counterparty || !draft) return;
    startTransition(async () => {
      const res = await updateCounterpartyAction({
        id: counterparty.id,
        ...draft,
        currency: draft.currency as "TRY" | "USD" | "EUR",
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Cari kart güncellendi.");
      onClose();
    });
  }

  return (
    <Dialog open={counterparty !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cari kartı düzenle</DialogTitle>
          <DialogDescription>
            {counterparty?.code} · Hareket görmüş carinin dövizi değiştirilemez; bakiyesi olan cari pasifleştirilemez.
          </DialogDescription>
        </DialogHeader>
        {draft ? (
          <form id="counterparty-edit-form" onSubmit={onSave}>
            <FieldGroup className="gap-3.5">
              <Field className="gap-1.5">
                <FieldLabel htmlFor="cp-edit-name">Unvan</FieldLabel>
                <Input id="cp-edit-name" value={draft.name} onChange={(e) => set("name", e.target.value)} required />
              </Field>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-type">Tür</FieldLabel>
                  <Select value={draft.type} onValueChange={(v) => set("type", v as Draft["type"])}>
                    <SelectTrigger id="cp-edit-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CUSTOMER">Müşteri</SelectItem>
                      <SelectItem value="SUPPLIER">Tedarikçi</SelectItem>
                      <SelectItem value="BOTH">Karma</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-currency">Para Birimi</FieldLabel>
                  <Select value={draft.currency} onValueChange={(v) => set("currency", v)}>
                    <SelectTrigger id="cp-edit-currency" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRY">TRY</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-tax-office">Vergi Dairesi</FieldLabel>
                  <Input
                    id="cp-edit-tax-office"
                    value={draft.taxOffice}
                    onChange={(e) => set("taxOffice", e.target.value)}
                  />
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-tax-number">VKN / TCKN</FieldLabel>
                  <Input
                    id="cp-edit-tax-number"
                    inputMode="numeric"
                    value={draft.taxNumber}
                    onChange={(e) => set("taxNumber", e.target.value)}
                  />
                </Field>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-email">E-Posta</FieldLabel>
                  <Input
                    id="cp-edit-email"
                    type="email"
                    value={draft.email}
                    onChange={(e) => set("email", e.target.value)}
                  />
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="cp-edit-phone">Telefon</FieldLabel>
                  <Input id="cp-edit-phone" value={draft.phone} onChange={(e) => set("phone", e.target.value)} />
                </Field>
              </div>
              <Field className="gap-1.5">
                <FieldLabel htmlFor="cp-edit-address">Adres</FieldLabel>
                <Textarea
                  id="cp-edit-address"
                  rows={2}
                  value={draft.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
              <Field orientation="horizontal" className="justify-between">
                <div>
                  <FieldLabel htmlFor="cp-edit-active">Aktif</FieldLabel>
                  <FieldDescription>Pasif cariler fatura ve tahsilat ekranlarında listelenmez.</FieldDescription>
                </div>
                <Switch id="cp-edit-active" checked={draft.isActive} onCheckedChange={(v) => set("isActive", v)} />
              </Field>
            </FieldGroup>
          </form>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Vazgeç
          </Button>
          <Button type="submit" form="counterparty-edit-form" disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

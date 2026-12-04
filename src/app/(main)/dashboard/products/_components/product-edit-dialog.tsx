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
import { VAT_RATE_OPTIONS } from "@/lib/accounting/invoice-calc";

import { updateProductAction } from "./actions";
import type { ProductRow } from "./products-workspace";

interface Draft {
  name: string;
  kind: ProductRow["kind"];
  unit: string;
  vatRate: number;
  criticalLevel: number;
  isActive: boolean;
}

export function ProductEditDialog({ product, onClose }: { product: ProductRow | null; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setDraft(
      product
        ? {
            name: product.name,
            kind: product.kind,
            unit: product.unit,
            vatRate: product.vatRate,
            criticalLevel: product.criticalLevel,
            isActive: product.isActive,
          }
        : null,
    );
  }, [product]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!product || !draft) return;
    startTransition(async () => {
      const res = await updateProductAction({ id: product.id, ...draft });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Kart güncellendi.");
      onClose();
    });
  }

  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Kartı düzenle</DialogTitle>
          <DialogDescription>
            {product?.code} · Fiyat değişikliği “Fiyat Geçmişi” sekmesinden yapılır, böylece geçmişi tutulur.
          </DialogDescription>
        </DialogHeader>
        {draft ? (
          <form id="product-edit-form" onSubmit={onSave}>
            <FieldGroup className="gap-3.5">
              <Field className="gap-1.5">
                <FieldLabel htmlFor="product-edit-name">Ad</FieldLabel>
                <Input
                  id="product-edit-name"
                  value={draft.name}
                  onChange={(e) => set("name", e.target.value)}
                  required
                />
              </Field>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="product-edit-kind">Tür</FieldLabel>
                  <Select value={draft.kind} onValueChange={(v) => set("kind", v as Draft["kind"])}>
                    <SelectTrigger id="product-edit-kind" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMMERCIAL_GOOD">Ticari Mal</SelectItem>
                      <SelectItem value="RAW_MATERIAL">Hammadde</SelectItem>
                      <SelectItem value="FINISHED_GOOD">Mamul</SelectItem>
                      <SelectItem value="SERVICE">Hizmet</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="product-edit-unit">Birim</FieldLabel>
                  <Input id="product-edit-unit" value={draft.unit} onChange={(e) => set("unit", e.target.value)} />
                </Field>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="product-edit-vat">KDV Oranı</FieldLabel>
                  <Select value={String(draft.vatRate)} onValueChange={(v) => set("vatRate", Number(v))}>
                    <SelectTrigger id="product-edit-vat" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VAT_RATE_OPTIONS.map((rate) => (
                        <SelectItem key={rate} value={String(rate)}>
                          %{rate}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="product-edit-critical">Kritik Seviye</FieldLabel>
                  <Input
                    id="product-edit-critical"
                    type="number"
                    min="0"
                    step="any"
                    disabled={draft.kind === "SERVICE"}
                    value={draft.criticalLevel}
                    onChange={(e) => set("criticalLevel", Number(e.target.value))}
                  />
                </Field>
              </div>
              <Field orientation="horizontal" className="justify-between">
                <div>
                  <FieldLabel htmlFor="product-edit-active">Aktif</FieldLabel>
                  <FieldDescription>Pasif kartlar fatura ve teklif ekranlarında listelenmez.</FieldDescription>
                </div>
                <Switch id="product-edit-active" checked={draft.isActive} onCheckedChange={(v) => set("isActive", v)} />
              </Field>
            </FieldGroup>
          </form>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Vazgeç
          </Button>
          <Button type="submit" form="product-edit-form" disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

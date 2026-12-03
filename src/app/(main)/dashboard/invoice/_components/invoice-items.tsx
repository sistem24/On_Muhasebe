import * as React from "react";

import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import { DragDropProvider, type DragEndEvent } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { cn } from "cn";
import { GripVertical, PackageSearch, Plus, Trash2 } from "lucide-react";
import type { UseFormRegister, UseFormSetValue } from "react-hook-form";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import {
  formatInvoiceMoney,
  getLineAmount,
  type InvoiceCurrency,
  type InvoiceFormValues,
  type InvoiceLineItem,
  type InvoiceProductOption,
  mapVatRateToTaxId,
} from "./data";

export function InvoiceItems({ products }: { products: InvoiceProductOption[] }) {
  const { control, register, setValue } = useFormContext<InvoiceFormValues>();
  const { append, fields, move, remove } = useFieldArray({
    control,
    name: "items",
    keyName: "fieldKey",
  });
  const items = useWatch({ control, name: "items" }) ?? [];
  const currency = (useWatch({ control, name: "currency" }) ?? "TRY") as InvoiceCurrency;
  const invoiceType = useWatch({ control, name: "invoiceType" }) ?? "SALES";

  function handleDragEnd(event: DragEndEvent) {
    const { source } = event.operation;

    if (event.canceled || !isSortable(source) || source.initialIndex === source.index) {
      return;
    }

    move(source.initialIndex, source.index);
  }

  function handleAddItem() {
    const first = products[0];
    const isPurchase = invoiceType === "PURCHASE" || invoiceType === "PURCHASE_RETURN";
    append({
      id: `item-${Date.now()}`,
      productId: first?.id ?? "",
      description: first?.name ?? "",
      quantity: 1,
      unitPrice: first ? (isPurchase ? first.purchasePrice : first.salePrice) : 0,
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-card-title">Fatura Kalemleri</h2>
        <Button type="button" variant="ghost" size="sm" onClick={handleAddItem}>
          <Plus data-icon="inline-start" />
          Kalem Ekle
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-muted-foreground text-caption hidden items-center gap-2 px-1 font-medium md:grid md:grid-cols-[24px_minmax(0,1fr)_68px_110px_108px_32px]">
          <span />
          <span>Açıklama / Stok</span>
          <span className="px-2">Adet</span>
          <span className="px-2">Birim Fiyat</span>
          <span className="text-right">Satır Toplamı</span>
          <span />
        </div>

        <DragDropProvider onDragEnd={handleDragEnd}>
          <div className="flex flex-col gap-3">
            {fields.map((field, index) => (
              <SortableInvoiceItemRow
                key={field.id}
                id={field.id}
                index={index}
                item={items[index]}
                currency={currency}
                invoiceType={invoiceType}
                products={products}
                register={register}
                setValue={setValue}
                onRemove={() => {
                  if (fields.length > 1) {
                    remove(index);
                  }
                }}
              />
            ))}
          </div>
        </DragDropProvider>
      </div>
    </section>
  );
}

function SortableInvoiceItemRow({
  id,
  index,
  item,
  currency,
  invoiceType,
  products,
  register,
  setValue,
  onRemove,
}: {
  id: string;
  index: number;
  item?: InvoiceLineItem;
  currency: InvoiceCurrency;
  invoiceType: string;
  products: InvoiceProductOption[];
  register: UseFormRegister<InvoiceFormValues>;
  setValue: UseFormSetValue<InvoiceFormValues>;
  onRemove: () => void;
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const { handleRef, isDragging, ref } = useSortable({
    id,
    index,
    type: "invoice-item",
    accept: "invoice-item",
    group: "invoice-items",
    modifiers: [RestrictToVerticalAxis],
  });

  const isPurchase = invoiceType === "PURCHASE" || invoiceType === "PURCHASE_RETURN";

  return (
    <div
      ref={ref}
      className={cn(
        "grid min-w-0 grid-cols-[24px_minmax(0,0.8fr)_minmax(0,1fr)_32px] items-center gap-2 rounded-lg md:grid-cols-[24px_minmax(0,1fr)_68px_110px_108px_32px]",
        isDragging && "relative z-10 opacity-50",
      )}
    >
      <Button
        ref={handleRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground -ml-2 cursor-grab active:cursor-grabbing"
        aria-label={`Sırala ${id}`}
      >
        <GripVertical />
      </Button>

      <InputGroup className="min-w-0 max-md:col-span-3">
        <InputGroupInput
          className="text-body"
          placeholder="Ürün veya hizmet açıklaması"
          aria-label={`Kalem ${index + 1} açıklama`}
          {...register(`items.${index}.description` as const)}
        />
        <InputGroupAddon align="inline-end">
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <InputGroupButton size="icon-xs" title="Stok / Hizmet Kartından Seç">
                <PackageSearch className="size-3.5" />
              </InputGroupButton>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-2">
              <div className="text-muted-foreground text-caption mb-1.5 px-2 font-medium">Stok / Hizmet Kartları</div>
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {products.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    className="hover:bg-accent text-caption flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors"
                    onClick={() => {
                      setValue(`items.${index}.productId`, prod.id, { shouldDirty: true });
                      setValue(`items.${index}.description`, prod.name, { shouldDirty: true });
                      setValue(`items.${index}.unitPrice`, isPurchase ? prod.purchasePrice : prod.salePrice, {
                        shouldDirty: true,
                      });
                      setValue("taxId", mapVatRateToTaxId(prod.vatRate), { shouldDirty: true });
                      setPickerOpen(false);
                    }}
                  >
                    <span className="truncate font-medium">
                      {prod.code} — {prod.name}
                    </span>
                    <span className="text-muted-foreground shrink-0 pl-2 tabular-nums">
                      {formatInvoiceMoney(isPurchase ? prod.purchasePrice : prod.salePrice, currency)}
                    </span>
                  </button>
                ))}
                {products.length === 0 ? (
                  <div className="text-muted-foreground text-caption px-2 py-3 text-center">
                    Kayıtlı ürün bulunamadı.
                  </div>
                ) : null}
              </div>
            </PopoverContent>
          </Popover>
        </InputGroupAddon>
      </InputGroup>

      <Input
        type="number"
        min="0.01"
        step="any"
        className="text-body tabular-nums max-md:col-start-2 max-md:row-start-2"
        aria-label={`Kalem ${index + 1} adet`}
        {...register(`items.${index}.quantity` as const, { valueAsNumber: true })}
      />
      <Input
        type="number"
        min="0"
        step="0.01"
        className="text-body tabular-nums max-md:col-start-3 max-md:row-start-2"
        aria-label={`Kalem ${index + 1} birim fiyat`}
        {...register(`items.${index}.unitPrice` as const, { valueAsNumber: true })}
      />
      <div className="text-body min-w-0 text-right font-medium tabular-nums max-md:col-span-3 max-md:col-start-2 max-md:row-start-3 max-md:flex max-md:items-center max-md:justify-between max-md:text-left">
        <span className="text-muted-foreground hidden max-md:inline">Satır toplamı</span>
        <span className="truncate">{formatInvoiceMoney(getLineAmount(item), currency)}</span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="max-md:col-start-4 max-md:row-start-2"
        aria-label={`Kalem ${index + 1} sil`}
        onClick={onRemove}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

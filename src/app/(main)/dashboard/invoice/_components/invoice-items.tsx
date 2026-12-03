import * as React from "react";

import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import { DragDropProvider, type DragEndEvent } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { cn } from "cn";
import { GripVertical, PackageSearch, Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { VAT_RATE_OPTIONS, WITHHOLDING_OPTIONS } from "@/lib/accounting/invoice-calc";

import {
  createLineFromProduct,
  formatInvoiceMoney,
  getLineView,
  type InvoiceCurrency,
  type InvoiceFormValues,
  type InvoiceLineItem,
  type InvoiceProductOption,
  isPurchaseSide,
} from "./data";

export function InvoiceItems({ products }: { products: InvoiceProductOption[] }) {
  const { control } = useFormContext<InvoiceFormValues>();
  const { append, fields, move, remove } = useFieldArray({ control, name: "items", keyName: "fieldKey" });
  const items = useWatch({ control, name: "items" }) ?? [];
  const currency = (useWatch({ control, name: "currency" }) ?? "TRY") as InvoiceCurrency;
  const invoiceType = useWatch({ control, name: "invoiceType" }) ?? "SALES";

  function handleDragEnd(event: DragEndEvent) {
    const { source } = event.operation;
    if (event.canceled || !isSortable(source) || source.initialIndex === source.index) return;
    move(source.initialIndex, source.index);
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-card-title">Fatura Kalemleri</h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => append(createLineFromProduct(undefined, invoiceType))}
        >
          <Plus data-icon="inline-start" />
          Kalem Ekle
        </Button>
      </div>

      <DragDropProvider onDragEnd={handleDragEnd}>
        <div className="flex flex-col gap-3">
          {fields.map((field, index) => (
            <SortableInvoiceItemRow
              key={field.fieldKey}
              id={field.fieldKey}
              index={index}
              item={items[index]}
              currency={currency}
              purchaseSide={isPurchaseSide(invoiceType)}
              products={products}
              canRemove={fields.length > 1}
              onRemove={() => remove(index)}
            />
          ))}
        </div>
      </DragDropProvider>
    </section>
  );
}

function SortableInvoiceItemRow({
  id,
  index,
  item,
  currency,
  purchaseSide,
  products,
  canRemove,
  onRemove,
}: {
  id: string;
  index: number;
  item?: InvoiceLineItem;
  currency: InvoiceCurrency;
  purchaseSide: boolean;
  products: InvoiceProductOption[];
  canRemove: boolean;
  onRemove: () => void;
}) {
  const { control, register, setValue, formState } = useFormContext<InvoiceFormValues>();
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const { handleRef, isDragging, ref } = useSortable({
    id,
    index,
    type: "invoice-item",
    accept: "invoice-item",
    group: "invoice-items",
    modifiers: [RestrictToVerticalAxis],
  });

  const selected = products.find((p) => p.id === item?.productId);
  const line = getLineView(item);
  const lineError = formState.errors.items?.[index];
  const filtered = React.useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr");
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLocaleLowerCase("tr").includes(q) || p.code.toLocaleLowerCase("tr").includes(q),
    );
  }, [products, query]);

  function pickProduct(product: InvoiceProductOption) {
    const opts = { shouldDirty: true, shouldValidate: true };
    setValue(`items.${index}.productId`, product.id, opts);
    setValue(`items.${index}.description`, product.name, opts);
    setValue(`items.${index}.unitPrice`, purchaseSide ? product.purchasePrice : product.salePrice, opts);
    setValue(`items.${index}.vatRate`, product.vatRate, opts);
    setPickerOpen(false);
    setQuery("");
  }

  return (
    <div
      ref={ref}
      className={cn(
        "bg-muted/30 flex flex-col gap-2 rounded-lg border p-2.5",
        isDragging && "relative z-10 opacity-50",
      )}
    >
      <div className="grid min-w-0 grid-cols-[24px_minmax(0,1fr)_32px] items-center gap-2">
        <Button
          ref={handleRef}
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground -ml-1 cursor-grab active:cursor-grabbing"
          aria-label={`${index + 1}. kalemi taşı`}
        >
          <GripVertical />
        </Button>

        <InputGroup className="min-w-0" data-invalid={Boolean(lineError?.productId) || undefined}>
          <InputGroupInput
            className="text-body"
            placeholder="Stok/hizmet kartı seçin"
            aria-label={`${index + 1}. kalem açıklama`}
            aria-invalid={Boolean(lineError?.productId)}
            {...register(`items.${index}.description` as const)}
          />
          <InputGroupAddon align="inline-end">
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <InputGroupButton
                  size="icon-xs"
                  title="Stok / hizmet kartından seç"
                  aria-label="Stok / hizmet kartından seç"
                >
                  <PackageSearch className="size-3.5" />
                </InputGroupButton>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-2">
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Kod veya ad ile ara"
                  className="text-body mb-2 h-8"
                  aria-label="Stok / hizmet ara"
                />
                <div className="max-h-60 space-y-0.5 overflow-y-auto">
                  {filtered.map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      className="hover:bg-accent text-caption flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors"
                      onClick={() => pickProduct(prod)}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{prod.name}</span>
                        <span className="text-muted-foreground block">
                          {prod.code}
                          {prod.kind !== "SERVICE" ? ` · Stok: ${prod.stockQuantity} ${prod.unit}` : " · Hizmet"}
                        </span>
                      </span>
                      <span className="text-muted-foreground shrink-0 tabular-nums">
                        {formatInvoiceMoney(purchaseSide ? prod.purchasePrice : prod.salePrice, currency)}
                      </span>
                    </button>
                  ))}
                  {filtered.length === 0 ? (
                    <div className="text-muted-foreground text-caption px-2 py-3 text-center">
                      Eşleşen stok/hizmet kartı yok.
                    </div>
                  ) : null}
                </div>
              </PopoverContent>
            </Popover>
          </InputGroupAddon>
        </InputGroup>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`${index + 1}. kalemi sil`}
          disabled={!canRemove}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      </div>

      {/* Tek kopya alanlar: aynı form alanını iki kez kaydetmek (mobil/masaüstü) değerleri bozar. */}
      <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_88px_112px_136px] lg:pl-8">
        <InputGroup>
          <InputGroupInput
            type="number"
            min="0"
            step="any"
            className="text-body tabular-nums"
            aria-label={`${index + 1}. kalem miktar`}
            {...register(`items.${index}.quantity` as const, { valueAsNumber: true })}
          />
          <InputGroupAddon align="inline-end" className="text-caption">
            {selected?.unit ?? "Adet"}
          </InputGroupAddon>
        </InputGroup>
        <InputGroup>
          <InputGroupInput
            type="number"
            min="0"
            step="0.0001"
            className="text-body tabular-nums"
            aria-label={`${index + 1}. kalem birim fiyat`}
            {...register(`items.${index}.unitPrice` as const, { valueAsNumber: true })}
          />
          <InputGroupAddon align="inline-end" className="text-caption">
            {currency}
          </InputGroupAddon>
        </InputGroup>
        <InputGroup>
          <InputGroupInput
            type="number"
            min="0"
            max="100"
            step="0.01"
            className="text-body tabular-nums"
            aria-label={`${index + 1}. kalem iskonto oranı`}
            {...register(`items.${index}.discountRate` as const, { valueAsNumber: true })}
          />
          <InputGroupAddon align="inline-end" className="text-caption">
            % İsk.
          </InputGroupAddon>
        </InputGroup>
        <Controller
          control={control}
          name={`items.${index}.vatRate`}
          render={({ field }) => (
            <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
              <SelectTrigger size="sm" className="text-body w-full" aria-label={`${index + 1}. kalem KDV oranı`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VAT_RATE_OPTIONS.map((rate) => (
                  <SelectItem key={rate} value={String(rate)}>
                    KDV %{rate}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <Controller
          control={control}
          name={`items.${index}.withholdingTenths`}
          render={({ field }) => (
            <Select value={String(field.value ?? 0)} onValueChange={(v) => field.onChange(Number(v))}>
              <SelectTrigger size="sm" className="text-body w-full" aria-label={`${index + 1}. kalem KDV tevkifatı`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WITHHOLDING_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={String(opt.value)}>
                    {opt.value === 0 ? opt.label : `Tevkifat ${opt.label}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="text-body flex min-w-0 items-center justify-end gap-3 px-1">
        {line.withheldVat > 0 ? (
          <span className="text-caption text-muted-foreground truncate">
            Tevkifat {formatInvoiceMoney(line.withheldVat, currency)}
          </span>
        ) : null}
        <span className="font-medium tabular-nums">{formatInvoiceMoney(line.lineTotal, currency)}</span>
      </div>
      {lineError?.productId?.message ? (
        <p className="text-destructive text-caption px-1">{lineError.productId.message}</p>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Eye, FileClock, Loader2, Save, Send } from "lucide-react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { InvoiceStatus, InvoiceType } from "@/generated/prisma/client";

import { createInvoiceAction, deleteInvoiceDraftAction, saveInvoiceDraftAction } from "./actions";
import {
  createDefaultInvoiceValues,
  getInvoiceDiscount,
  getInvoiceSubtotal,
  getInvoiceTaxOption,
  type InvoiceBankOption,
  type InvoiceCurrency,
  type InvoiceFormValues,
  type InvoiceProductOption,
  type InvoiceToDetails,
  mapVatRateToTaxId,
} from "./data";
import { InvoiceForm } from "./invoice-form";
import { InvoicePreview } from "./invoice-preview";

const AUTO_DRAFT_STORAGE_KEY = "onmuhasebe_invoice_autodraft_v2";

export interface SavedDraftRow {
  id: string;
  title: string;
  type: InvoiceType;
  updatedAt: string;
  payload: Partial<InvoiceFormValues>;
}

export interface InvoiceListRow {
  id: string;
  invoiceNumber: string;
  type: InvoiceType;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyEmail: string;
  counterpartyAddressLines: string[];
  counterpartyTaxId: string;
  issueDateIso: string;
  dueDateIso: string;
  issueDate: string;
  currency: string;
  subtotal: number;
  discountTotal: number;
  vatTotal: number;
  grandTotal: number;
  paidAmount: number;
  status: InvoiceStatus;
  notes: string;
  items: Array<{
    id: string;
    productId: string;
    description: string;
    quantity: number;
    unitPrice: number;
    discountRate: number;
    vatRate: number;
  }>;
}

interface TenantInfoProps {
  name: string;
  email: string;
  phone: string;
  website: string;
  addressLines: string[];
  taxId: string;
  issuerName: string;
}

interface InvoiceWorkspaceProps {
  dbReady: boolean;
  tenantInfo: TenantInfoProps;
  bankAccounts: InvoiceBankOption[];
  counterparties: InvoiceToDetails[];
  products: InvoiceProductOption[];
  invoices: InvoiceListRow[];
  drafts: SavedDraftRow[];
}

const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = {
  SALES: "Satış Faturası",
  PURCHASE: "Alış Faturası",
  SALES_RETURN: "Satış İade",
  PURCHASE_RETURN: "Alış İade",
};

const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; tone: StatusTone }> = {
  DRAFT: { label: "Taslak", tone: "muted" },
  POSTED: { label: "Kesildi", tone: "info" },
  PARTIAL_PAID: { label: "Kısmi Ödendi", tone: "warning" },
  PAID: { label: "Ödendi", tone: "success" },
  CANCELLED: { label: "İptal", tone: "destructive" },
};

export function InvoiceWorkspace({
  dbReady,
  tenantInfo,
  bankAccounts,
  counterparties,
  products,
  invoices,
  drafts,
}: InvoiceWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [clients, setClients] = useState<InvoiceToDetails[]>(counterparties);
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>(undefined);
  const [draftModalOpen, setDraftModalOpen] = useState(drafts.length > 0);
  const [localAutoDraft, setLocalAutoDraft] = useState<InvoiceFormValues | null>(null);

  const defaultBank = bankAccounts[0];
  let defaultBankLabel = "Merkez Banka Hesabı";
  if (defaultBank) {
    defaultBankLabel = defaultBank.branch ? `${defaultBank.bankName} (${defaultBank.branch})` : defaultBank.bankName;
  }
  const nextRefNumber = `FTR-${new Date().getFullYear()}-${String(invoices.length + 1).padStart(3, "0")}`;

  const initialValues = createDefaultInvoiceValues({
    referenceNumber: nextRefNumber,
    from: {
      ...tenantInfo,
      paymentAccountName: defaultBankLabel,
      routingNumber:
        [defaultBank?.iban, defaultBank?.accountNumber].find((value) => Boolean(value)) ??
        "TR00 0000 0000 0000 0000 0000 00",
    },
    client: clients[0],
    firstProduct: products[0],
  });

  const form = useForm<InvoiceFormValues>({
    defaultValues: initialValues,
  });

  const watchedInvoice = (useWatch({ control: form.control }) as InvoiceFormValues | undefined) ?? initialValues;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AUTO_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InvoiceFormValues;
        if (Array.isArray(parsed.items) && parsed.items.length > 0 && parsed.referenceNumber !== nextRefNumber) {
          setLocalAutoDraft(parsed);
          setDraftModalOpen(true);
        }
      }
    } catch {
      // Ignore storage read error
    }
  }, [nextRefNumber]);

  useEffect(() => {
    const subscription = form.watch((value, info) => {
      if (!info.name) return;
      try {
        window.localStorage.setItem(AUTO_DRAFT_STORAGE_KEY, JSON.stringify(value));
      } catch {
        // Ignore storage write error
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  function clearLocalDraft() {
    window.localStorage.removeItem(AUTO_DRAFT_STORAGE_KEY);
    setLocalAutoDraft(null);
  }

  function loadDraftPayload(payload: Partial<InvoiceFormValues>, draftId?: string) {
    form.reset({
      ...initialValues,
      ...payload,
      from: { ...initialValues.from, ...(payload.from ?? {}) },
      to: payload.to ?? initialValues.to,
      items: payload.items && payload.items.length > 0 ? payload.items : initialValues.items,
    });
    setActiveDraftId(draftId);
    setDraftModalOpen(false);
    toast.info("Taslak fatura formuna yüklendi.");
  }

  function handleLoadSavedInvoiceToPreview(inv: InvoiceListRow) {
    const taxRate = inv.items[0]?.vatRate ?? 20;
    form.reset({
      ...initialValues,
      invoiceType: inv.type,
      currency: (inv.currency as InvoiceCurrency) || "TRY",
      referenceNumber: inv.invoiceNumber,
      issuedDate: inv.issueDateIso,
      paymentDueDate: inv.dueDateIso,
      notes: inv.notes,
      to: {
        id: inv.counterpartyId,
        name: inv.counterpartyName,
        email: inv.counterpartyEmail,
        addressLines: inv.counterpartyAddressLines,
        taxId: inv.counterpartyTaxId,
      },
      taxId: mapVatRateToTaxId(taxRate),
      discountType: "fixed",
      discountValue: inv.discountTotal,
      items:
        inv.items.length > 0
          ? inv.items.map((it) => ({
              id: it.id,
              productId: it.productId,
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
            }))
          : initialValues.items,
    });
    toast.success(`${inv.invoiceNumber} faturası önizlemeye yüklendi.`);
  }

  function handleSaveDbDraft() {
    if (!dbReady) {
      toast.info("Önizleme modu: Taslak tarayıcınızda otomatik olarak saklanır.");
      return;
    }

    const values = form.getValues();
    startTransition(async () => {
      const res = await saveInvoiceDraftAction({
        id: activeDraftId,
        title: `${values.referenceNumber} - Taslak`,
        type: values.invoiceType,
        payload: values as unknown as Record<string, unknown>,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveDraftId(res.draftId);
      toast.success("Fatura taslağı veritabanına kaydedildi.");
      router.refresh();
    });
  }

  function handleDeleteDbDraft(draftId: string) {
    if (!dbReady) return;
    startTransition(async () => {
      await deleteInvoiceDraftAction(draftId);
      toast.success("Taslak silindi.");
      router.refresh();
    });
  }

  function handleSubmitInvoice() {
    if (!dbReady) {
      toast.info("Önizleme modu: Veritabanı bağlantısı aktif olduğunda gerçek fatura kaydı oluşturulur.");
      return;
    }

    const values = form.getValues();
    const counterpartyExists = clients.some((c) => c.id === values.to.id);
    if (!counterpartyExists || !values.to.id) {
      toast.error("Lütfen geçerli bir cari hesap seçin.");
      return;
    }

    const validItems = (values.items ?? []).filter((it) => it.quantity > 0);
    if (validItems.length === 0) {
      toast.error("En az bir geçerli fatura kalemi eklemelisiniz.");
      return;
    }

    const fallbackProductId = products[0]?.id ?? "";
    const hasMissingProduct = validItems.some((it) => !it.productId && !fallbackProductId);
    if (hasMissingProduct) {
      toast.error("En az bir stok/hizmet kartı seçilmelidir.");
      return;
    }

    const subtotal = getInvoiceSubtotal(values);
    const totalDiscount = getInvoiceDiscount(values);
    const effectiveDiscountRate = subtotal > 0 ? Math.min(100, (totalDiscount / subtotal) * 100) : 0;
    const vatRate = getInvoiceTaxOption(values).rate;

    startTransition(async () => {
      const res = await createInvoiceAction({
        invoiceNumber: values.referenceNumber,
        type: values.invoiceType,
        counterpartyId: values.to.id,
        issueDate: values.issuedDate,
        dueDate: values.paymentDueDate,
        currency: values.currency,
        notes: values.notes,
        draftId: activeDraftId,
        items: validItems.map((it) => ({
          productId: it.productId || fallbackProductId,
          description: it.description,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountRate: effectiveDiscountRate,
          vatRate,
        })),
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      clearLocalDraft();
      setActiveDraftId(undefined);
      toast.success("Fatura kaydedildi; stok hareketleri ve cari bakiye güncellendi.");
      form.reset({
        ...initialValues,
        referenceNumber: `FTR-${new Date().getFullYear()}-${String(invoices.length + 2).padStart(3, "0")}`,
      });
      router.refresh();
    });
  }

  const totalPendingDrafts = drafts.length + (localAutoDraft ? 1 : 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl leading-none font-medium tracking-tight">Yeni Fatura Oluştur</h1>
            <StatusBadge label={dbReady ? `${invoices.length} Kayıtlı Fatura` : "Önizleme Modu"} tone="info" />
          </div>
          <p className="text-muted-foreground text-sm">
            Fatura detaylarını ekleyin, canlı kağıt önizlemeyi inceleyin ve carinize kaydedin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {totalPendingDrafts > 0 ? (
            <Dialog open={draftModalOpen} onOpenChange={setDraftModalOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline">
                  <FileClock data-icon="inline-start" />
                  Taslaklar ({totalPendingDrafts})
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader className="pr-6">
                  <DialogTitle>Bekleyen Taslaklar</DialogTitle>
                  <DialogDescription>Yarım kalan fatura formlarını yükleyebilir veya silebilirsiniz.</DialogDescription>
                </DialogHeader>
                <div className="min-w-0 space-y-3">
                  {localAutoDraft ? (
                    <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                      <div className="min-w-0 flex-1">
                        <Typography variant="label" className="block truncate">
                          Otomatik Tarayıcı Taslağı ({localAutoDraft.referenceNumber})
                        </Typography>
                        <Typography variant="caption" className="block truncate">
                          {INVOICE_TYPE_LABEL[localAutoDraft.invoiceType]} • {localAutoDraft.items.length} kalem
                        </Typography>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button type="button" size="sm" onClick={() => loadDraftPayload(localAutoDraft)}>
                          Formu Yükle
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={clearLocalDraft}>
                          Sil
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {drafts.map((d) => (
                    <div
                      key={d.id}
                      className="border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Typography variant="label" className="block truncate">
                          {d.title}
                        </Typography>
                        <Typography variant="caption" className="block truncate">
                          {INVOICE_TYPE_LABEL[d.type]} • {d.updatedAt}
                        </Typography>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button type="button" size="sm" onClick={() => loadDraftPayload(d.payload, d.id)}>
                          Formu Yükle
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => handleDeleteDbDraft(d.id)}>
                          Sil
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
          ) : null}

          <Button type="button" variant="outline" onClick={handleSaveDbDraft} disabled={isPending}>
            <Save data-icon="inline-start" />
            Taslak Kaydet
          </Button>
          <Button type="button" onClick={handleSubmitInvoice} disabled={isPending}>
            {isPending ? (
              <Loader2 className="animate-spin" data-icon="inline-start" />
            ) : (
              <Send data-icon="inline-start" />
            )}
            Faturayı Kaydet
          </Button>
        </div>
      </div>

      <FormProvider {...form}>
        <form className="grid gap-5 xl:grid-cols-2" noValidate onSubmit={(event) => event.preventDefault()}>
          <InvoiceForm
            dbReady={dbReady}
            clients={clients}
            products={products}
            bankAccounts={bankAccounts}
            onClientCreated={(created) => setClients((prev) => [created, ...prev])}
          />
          <InvoicePreview invoice={watchedInvoice} />
        </form>
      </FormProvider>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Kesilen Faturalar</CardTitle>
            <CardDescription>
              Son faturalar — herhangi bir satırı tıklayarak yukarıdaki canlı kağıt önizlemeye yükleyebilirsiniz.
            </CardDescription>
          </div>
          <ExportToolbar
            title="Kesilen Faturalar Listesi"
            subtitle="Stok, hizmet ve cari bakiyesi işlenmiş fatura kayıtları"
            fileName="kesilen-faturalar"
            columns={["Fatura No", "Tür", "Tarih", "Cari", "Durum", "Ödenen", "Genel Toplam"]}
            rows={invoices.map((inv) => [
              inv.invoiceNumber,
              INVOICE_TYPE_LABEL[inv.type],
              inv.issueDate,
              inv.counterpartyName,
              INVOICE_STATUS_META[inv.status].label,
              `${inv.paidAmount.toFixed(2)} ${inv.currency}`,
              `${inv.grandTotal.toFixed(2)} ${inv.currency}`,
            ])}
          />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fatura No</TableHead>
                  <TableHead>Tür</TableHead>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Cari</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">Genel Toplam</TableHead>
                  <TableHead className="text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs">{inv.invoiceNumber}</TableCell>
                    <TableCell className="text-xs">{INVOICE_TYPE_LABEL[inv.type]}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{inv.issueDate}</TableCell>
                    <TableCell className="font-medium">{inv.counterpartyName}</TableCell>
                    <TableCell>
                      <StatusBadge
                        label={INVOICE_STATUS_META[inv.status].label}
                        tone={INVOICE_STATUS_META[inv.status].tone}
                      />
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      <MoneyText amount={inv.grandTotal} currency={inv.currency} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleLoadSavedInvoiceToPreview(inv)}
                      >
                        <Eye className="size-3.5" />
                        Önizle
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

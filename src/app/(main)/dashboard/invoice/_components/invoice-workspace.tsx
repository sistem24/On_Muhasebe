"use client";

import { useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Ban, Eye, FileClock, Loader2, Save, Send } from "lucide-react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { InvoiceStatus, InvoiceType } from "@/generated/prisma/client";

import { cancelInvoiceAction, createInvoiceAction, deleteInvoiceDraftAction, saveInvoiceDraftAction } from "./actions";
import {
  createDefaultInvoiceValues,
  type InvoiceBankOption,
  type InvoiceCurrency,
  type InvoiceFormValues,
  type InvoiceFromDetails,
  type InvoiceProductOption,
  type InvoiceToDetails,
  needsExternalNumber,
} from "./data";
import { InvoiceForm } from "./invoice-form";
import { InvoicePreview } from "./invoice-preview";

const AUTO_DRAFT_STORAGE_KEY = "onmuhasebe_invoice_autodraft_v3";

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
  counterparty: InvoiceToDetails;
  issueDateIso: string;
  dueDateIso: string;
  issueDate: string;
  currency: string;
  exchangeRate: number;
  grandTotal: number;
  payableTotal: number;
  paidAmount: number;
  status: InvoiceStatus;
  notes: string;
  items: InvoiceFormValues["items"];
}

interface InvoiceWorkspaceProps {
  issuer: Omit<InvoiceFromDetails, "paymentAccountName" | "routingNumber">;
  bankAccounts: InvoiceBankOption[];
  counterparties: InvoiceToDetails[];
  products: InvoiceProductOption[];
  invoices: InvoiceListRow[];
  drafts: SavedDraftRow[];
}

export const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = {
  SALES: "Satış Faturası",
  PURCHASE: "Alış Faturası",
  SALES_RETURN: "Satış İade",
  PURCHASE_RETURN: "Alış İade",
};

const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; tone: StatusTone }> = {
  DRAFT: { label: "Taslak", tone: "muted" },
  POSTED: { label: "Açık", tone: "info" },
  PARTIAL_PAID: { label: "Kısmi Ödendi", tone: "warning" },
  PAID: { label: "Kapandı", tone: "success" },
  CANCELLED: { label: "İptal", tone: "destructive" },
};

function hasContent(values: Partial<InvoiceFormValues> | null | undefined): boolean {
  const hasClient = Boolean(values?.to?.id);
  const hasProduct = values?.items?.some((it) => Boolean(it.productId)) === true;
  return hasClient || hasProduct;
}

export function InvoiceWorkspace({
  issuer,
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
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [localAutoDraft, setLocalAutoDraft] = useState<InvoiceFormValues | null>(null);
  const [cancelTarget, setCancelTarget] = useState<InvoiceListRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const defaultBank = bankAccounts[0];
  const initialValues = createDefaultInvoiceValues({
    from: {
      ...issuer,
      paymentAccountName: defaultBank ? [defaultBank.bankName, defaultBank.branch].filter(Boolean).join(" — ") : "",
      routingNumber: defaultBank?.iban ?? defaultBank?.accountNumber ?? "",
    },
  });

  const form = useForm<InvoiceFormValues>({ defaultValues: initialValues });
  const watchedInvoice = (useWatch({ control: form.control }) as InvoiceFormValues | undefined) ?? initialValues;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AUTO_DRAFT_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as InvoiceFormValues) : null;
      if (hasContent(parsed)) setLocalAutoDraft(parsed);
    } catch {
      // Bozuk yerel taslak yok sayılır.
    }
  }, []);

  useEffect(() => {
    const subscription = form.watch((value, info) => {
      if (!info.name) return;
      try {
        window.localStorage.setItem(AUTO_DRAFT_STORAGE_KEY, JSON.stringify(value));
      } catch {
        // Depolama dolu/kapalı olabilir.
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  function clearLocalDraft() {
    window.localStorage.removeItem(AUTO_DRAFT_STORAGE_KEY);
    setLocalAutoDraft(null);
  }

  function resetForm(values: Partial<InvoiceFormValues> = {}) {
    form.reset({
      ...initialValues,
      ...values,
      from: { ...initialValues.from, ...(values.from ?? {}) },
      to: values.to ?? initialValues.to,
      items: values.items && values.items.length > 0 ? values.items : initialValues.items,
    });
  }

  function loadDraftPayload(payload: Partial<InvoiceFormValues>, draftId?: string) {
    resetForm(payload);
    setActiveDraftId(draftId);
    setDraftModalOpen(false);
    toast.info("Taslak fatura formuna yüklendi.");
  }

  function previewSavedInvoice(inv: InvoiceListRow) {
    resetForm({
      invoiceType: inv.type,
      currency: (inv.currency as InvoiceCurrency) || "TRY",
      exchangeRate: inv.exchangeRate,
      referenceNumber: inv.invoiceNumber,
      issuedDate: inv.issueDateIso,
      paymentDueDate: inv.dueDateIso,
      notes: inv.notes,
      to: inv.counterparty,
      items: inv.items,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.info(`${inv.invoiceNumber} önizlemeye yüklendi. Kaydetmek yeni bir fatura oluşturur.`);
  }

  function handleSaveDbDraft() {
    const values = form.getValues();
    startTransition(async () => {
      const res = await saveInvoiceDraftAction({
        id: activeDraftId,
        title: `${INVOICE_TYPE_LABEL[values.invoiceType]} — ${values.to.name || "cari seçilmedi"}`,
        type: values.invoiceType,
        payload: values as unknown as Record<string, unknown>,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setActiveDraftId(res.draftId);
      toast.success("Taslak kaydedildi.");
      router.refresh();
    });
  }

  function handleDeleteDbDraft(draftId: string) {
    startTransition(async () => {
      await deleteInvoiceDraftAction(draftId);
      toast.success("Taslak silindi.");
      router.refresh();
    });
  }

  function handleSubmitInvoice() {
    const values = form.getValues();
    form.clearErrors();

    if (!values.to.id || !clients.some((c) => c.id === values.to.id)) {
      toast.error("Lütfen bir cari hesap seçin.");
      return;
    }
    if (needsExternalNumber(values.invoiceType) && !values.referenceNumber.trim()) {
      form.setError("referenceNumber", { message: "Alınan faturanın numarasını giriniz." });
      toast.error("Alınan faturanın numarasını giriniz.");
      return;
    }
    let missing = false;
    values.items.forEach((it, i) => {
      if (!it.productId) {
        form.setError(`items.${i}.productId`, { message: "Stok/hizmet kartı seçiniz." });
        missing = true;
      }
    });
    if (missing) {
      toast.error("Her kalem için bir stok/hizmet kartı seçiniz.");
      return;
    }

    startTransition(async () => {
      const res = await createInvoiceAction({
        externalNumber: values.referenceNumber,
        type: values.invoiceType,
        counterpartyId: values.to.id,
        issueDate: values.issuedDate,
        dueDate: values.paymentDueDate,
        currency: values.currency,
        exchangeRate: values.currency === "TRY" ? 1 : values.exchangeRate,
        notes: values.notes,
        draftId: activeDraftId,
        items: values.items.map((it) => ({
          productId: it.productId,
          description: it.description,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountRate: it.discountRate || 0,
          vatRate: it.vatRate,
          withholdingTenths: it.withholdingTenths || 0,
        })),
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      clearLocalDraft();
      setActiveDraftId(undefined);
      toast.success(`${res.invoiceNumber} kaydedildi; stok ve cari bakiye güncellendi.`);
      resetForm();
      router.refresh();
    });
  }

  function handleCancelInvoice() {
    if (!cancelTarget) return;
    startTransition(async () => {
      const res = await cancelInvoiceAction({ invoiceId: cancelTarget.id, reason: cancelReason });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${cancelTarget.invoiceNumber} iptal edildi; stok ve cari etkisi geri alındı.`);
      setCancelTarget(null);
      setCancelReason("");
      router.refresh();
    });
  }

  const totalPendingDrafts = drafts.length + (localAutoDraft ? 1 : 0);

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Faturalar"
        description="Alış/satış faturası düzenleyin; satır bazında KDV, iskonto ve tevkifat stok ve cari bakiyeye işlenir."
        badge={<StatusBadge label={`${invoices.length} fatura`} tone="info" />}
        actions={
          <>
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
                    <DialogDescription>Yarım kalan fatura formlarını yükleyin ya da silin.</DialogDescription>
                  </DialogHeader>
                  <div className="min-w-0 space-y-3">
                    {localAutoDraft ? (
                      <DraftRow
                        title="Tarayıcıda otomatik kaydedilen form"
                        subtitle={`${INVOICE_TYPE_LABEL[localAutoDraft.invoiceType]} • ${localAutoDraft.items.length} kalem`}
                        onLoad={() => loadDraftPayload(localAutoDraft)}
                        onDelete={clearLocalDraft}
                      />
                    ) : null}
                    {drafts.map((d) => (
                      <DraftRow
                        key={d.id}
                        title={d.title}
                        subtitle={`${INVOICE_TYPE_LABEL[d.type]} • ${d.updatedAt}`}
                        onLoad={() => loadDraftPayload(d.payload, d.id)}
                        onDelete={() => handleDeleteDbDraft(d.id)}
                      />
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
          </>
        }
      />

      <FormProvider {...form}>
        <form className="grid gap-5 xl:grid-cols-2" noValidate onSubmit={(event) => event.preventDefault()}>
          <InvoiceForm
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
            <CardTitle>Son Faturalar</CardTitle>
            <CardDescription>Son 40 fatura. Önizle ile kağıt görünümüne yükleyebilirsiniz.</CardDescription>
          </div>
          <ExportToolbar
            title="Faturalar"
            subtitle="Stok ve cari bakiyesine işlenmiş fatura kayıtları"
            fileName="faturalar"
            columns={["Fatura No", "Tür", "Tarih", "Cari", "Durum", "Ödenecek", "Ödenen"]}
            rows={invoices.map((inv) => [
              inv.invoiceNumber,
              INVOICE_TYPE_LABEL[inv.type],
              inv.issueDate,
              inv.counterparty.name,
              INVOICE_STATUS_META[inv.status].label,
              `${inv.payableTotal.toFixed(2)} ${inv.currency}`,
              `${inv.paidAmount.toFixed(2)} ${inv.currency}`,
            ])}
          />
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Henüz fatura yok</EmptyTitle>
                <EmptyDescription>Yukarıdaki formla ilk faturanızı düzenleyin.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fatura No</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">Ödenecek</TableHead>
                    <TableHead className="text-right">Kalan</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id} className={inv.status === "CANCELLED" ? "opacity-60" : undefined}>
                      <TableCell className="text-caption font-mono">{inv.invoiceNumber}</TableCell>
                      <TableCell className="text-caption">{INVOICE_TYPE_LABEL[inv.type]}</TableCell>
                      <TableCell className="text-muted-foreground text-caption">{inv.issueDate}</TableCell>
                      <TableCell className="font-medium">{inv.counterparty.name}</TableCell>
                      <TableCell>
                        <StatusBadge
                          label={INVOICE_STATUS_META[inv.status].label}
                          tone={INVOICE_STATUS_META[inv.status].tone}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={inv.payableTotal} currency={inv.currency} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText
                          amount={inv.status === "CANCELLED" ? 0 : inv.payableTotal - inv.paidAmount}
                          currency={inv.currency}
                        />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button type="button" variant="ghost" size="sm" onClick={() => previewSavedInvoice(inv)}>
                          <Eye className="size-3.5" />
                          Önizle
                        </Button>
                        {inv.status === "POSTED" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() => setCancelTarget(inv)}
                          >
                            <Ban className="size-3.5" />
                            İptal
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={cancelTarget !== null} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{cancelTarget?.invoiceNumber} iptal edilsin mi?</DialogTitle>
            <DialogDescription>
              Faturanın stok hareketleri ve cari bakiyeye etkisi geri alınır. Fatura silinmez, “İptal” olarak kalır.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="İptal nedeni (zorunlu)"
            rows={3}
            aria-label="İptal nedeni"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={isPending}>
              Vazgeç
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancelInvoice}
              disabled={isPending || cancelReason.trim().length < 3}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Faturayı İptal Et
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DraftRow({
  title,
  subtitle,
  onLoad,
  onDelete,
}: {
  title: string;
  subtitle: string;
  onLoad: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div className="min-w-0 flex-1">
        <Typography variant="label" className="block truncate">
          {title}
        </Typography>
        <Typography variant="caption" className="block truncate">
          {subtitle}
        </Typography>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" size="sm" onClick={onLoad}>
          Formu Yükle
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDelete}>
          Sil
        </Button>
      </div>
    </div>
  );
}

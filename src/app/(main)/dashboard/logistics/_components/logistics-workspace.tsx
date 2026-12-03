"use client";

import { useMemo, useState, useTransition } from "react";

import { CheckCircle2, FileSpreadsheet, FileText, Loader2, Plus, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OrderStatus, QuoteStatus, TradeDirection, WaybillStatus } from "@/generated/prisma/client";

import {
  convertQuoteToInvoiceAction,
  createOrderAction,
  createQuoteAction,
  createWaybillAction,
  invoiceWaybillPartialAction,
  updateQuoteDecisionAction,
} from "./actions";

export interface QuoteRow {
  id: string;
  quoteNumber: string;
  counterpartyName: string;
  issueDate: string;
  validUntil: string;
  status: QuoteStatus;
  rejectionReason: string | null;
  totalAmount: number;
  totalCost: number;
  profitMarginPct: number;
}

export interface OrderRow {
  id: string;
  orderNumber: string;
  direction: TradeDirection;
  counterpartyName: string;
  orderDate: string;
  status: OrderStatus;
  totalAmount: number;
}

export interface WaybillRow {
  id: string;
  waybillNumber: string;
  direction: TradeDirection;
  counterpartyName: string;
  issueDate: string;
  status: WaybillStatus;
  items: Array<{
    id: string;
    productName: string;
    shippedQty: number;
    invoicedQty: number;
    unitPrice: number;
  }>;
}

interface LogisticsWorkspaceProps {
  dbReady: boolean;
  counterparties: Array<{ id: string; name: string }>;
  products: Array<{
    id: string;
    code: string;
    name: string;
    purchasePrice: number;
    salePrice: number;
    vatRate: number;
  }>;
  quotes: QuoteRow[];
  orders: OrderRow[];
  waybills: WaybillRow[];
}

const QUOTE_META: Record<QuoteStatus, { label: string; tone: StatusTone }> = {
  DRAFT: { label: "Taslak", tone: "muted" },
  SENT: { label: "Gönderildi", tone: "info" },
  APPROVED: { label: "Onaylandı", tone: "success" },
  REJECTED: { label: "Reddedildi", tone: "destructive" },
  CONVERTED: { label: "Faturalandı", tone: "success" },
};

const WAYBILL_META: Record<WaybillStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: "Faturalanmadı", tone: "warning" },
  PARTIAL_INVOICED: { label: "Kısmi Faturalandı", tone: "info" },
  INVOICED: { label: "Tam Faturalandı", tone: "success" },
};

export function LogisticsWorkspace({
  dbReady,
  counterparties,
  products,
  quotes,
  orders,
  waybills,
}: LogisticsWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [minMarginFilter, setMinMarginFilter] = useState("0");
  const [quoteNo, setQuoteNo] = useState(
    `TKL-${new Date().getFullYear()}-${String(quotes.length + 1).padStart(3, "0")}`,
  );
  const [quoteCp, setQuoteCp] = useState(counterparties[0]?.id ?? "");
  const [quoteProduct, setQuoteProduct] = useState(products[0]?.id ?? "");
  const [quoteQty, setQuoteQty] = useState("1");
  const [quoteCost, setQuoteCost] = useState(String(products[0]?.purchasePrice ?? 0));
  const [quotePrice, setQuotePrice] = useState(String(products[0]?.salePrice ?? 0));
  const [quoteValid, setQuoteValid] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const [orderNo, setOrderNo] = useState(
    `SPR-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, "0")}`,
  );
  const [orderDir, setOrderDir] = useState<TradeDirection>("SALES");
  const [orderCp, setOrderCp] = useState(counterparties[0]?.id ?? "");
  const [orderProduct, setOrderProduct] = useState(products[0]?.id ?? "");
  const [orderQty, setOrderQty] = useState("1");
  const [orderPrice, setOrderPrice] = useState(String(products[0]?.salePrice ?? 0));

  const [wbNo, setWbNo] = useState(`IRS-${new Date().getFullYear()}-${String(waybills.length + 1).padStart(3, "0")}`);
  const [wbDir, setWbDir] = useState<TradeDirection>("SALES");
  const [wbCp, setWbCp] = useState(counterparties[0]?.id ?? "");
  const [wbProduct, setWbProduct] = useState(products[0]?.id ?? "");
  const [wbQty, setWbQty] = useState("5");
  const [wbPrice, setWbPrice] = useState(String(products[0]?.salePrice ?? 0));

  const [partialQtyMap, setPartialQtyMap] = useState<Record<string, string>>({});

  const filteredQuotes = useMemo(() => {
    const threshold = Number(minMarginFilter || 0);
    return quotes.filter((q) => q.profitMarginPct >= threshold);
  }, [quotes, minMarginFilter]);

  const unbilledSalesWaybills = waybills.filter((w) => w.direction === "SALES" && w.status !== "INVOICED");
  const unbilledPurchaseWaybills = waybills.filter((w) => w.direction === "PURCHASE" && w.status !== "INVOICED");

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda veritabanı kaydı yapılmaz.");
      return false;
    }
    return true;
  }

  function handleSelectQuoteProduct(productId: string) {
    setQuoteProduct(productId);
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setQuoteCost(String(prod.purchasePrice));
      setQuotePrice(String(prod.salePrice));
    }
  }

  function onAddQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createQuoteAction({
        quoteNumber: quoteNo,
        counterpartyId: quoteCp,
        issueDate: new Date().toISOString().slice(0, 10),
        validUntil: quoteValid,
        items: [
          {
            productId: quoteProduct,
            quantity: Number(quoteQty),
            unitCost: Number(quoteCost),
            unitPrice: Number(quotePrice),
            discountRate: 0,
            vatRate: 20,
          },
        ],
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Satış teklifi oluşturuldu.");
    });
  }

  function onQuoteDecision(id: string, decision: "APPROVED" | "REJECTED") {
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await updateQuoteDecisionAction(id, decision, rejectReasons[id]);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(decision === "APPROVED" ? "Teklif onaylandı." : "Teklif reddedildi.");
    });
  }

  function onConvertQuote(id: string) {
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await convertQuoteToInvoiceAction(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Teklif tek tıkla faturaya dönüştürüldü.");
    });
  }

  function onAddOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createOrderAction({
        orderNumber: orderNo,
        direction: orderDir,
        counterpartyId: orderCp,
        orderDate: new Date().toISOString().slice(0, 10),
        productId: orderProduct,
        quantity: Number(orderQty),
        unitPrice: Number(orderPrice),
        vatRate: 20,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Sipariş kaydedildi.");
    });
  }

  function onAddWaybill(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createWaybillAction({
        waybillNumber: wbNo,
        direction: wbDir,
        counterpartyId: wbCp,
        issueDate: new Date().toISOString().slice(0, 10),
        productId: wbProduct,
        shippedQty: Number(wbQty),
        unitPrice: Number(wbPrice),
        vatRate: 20,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("İrsaliye oluşturuldu ve stok hareketi işlendi.");
    });
  }

  function onPartialInvoice(waybill: WaybillRow) {
    if (!guardPreview()) return;
    const lines = waybill.items.map((it) => ({
      waybillItemId: it.id,
      invoiceQty: Number(partialQtyMap[it.id] ?? it.shippedQty - it.invoicedQty),
    }));

    startTransition(async () => {
      const res = await invoiceWaybillPartialAction({
        waybillId: waybill.id,
        invoiceNumber: `FTR-${waybill.waybillNumber}-${Date.now().toString().slice(-3)}`,
        lines,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("İrsaliye kısmi/tam faturalandırıldı.");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Teklif, Sipariş & Sevkiyat Yönetimi"
        description="Kârlılık analizli satış teklifleri, sipariş takibi, irsaliyeler ve kısmi faturalandırma."
        badge={
          <StatusBadge
            label={`${unbilledSalesWaybills.length} Faturasız Satış / ${unbilledPurchaseWaybills.length} Bekleyen Alış`}
            tone="info"
          />
        }
      />

      <Tabs defaultValue="quotes" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="quotes" className="gap-1.5">
            <FileText className="size-3.5" />
            Teklif Yönetimi
          </TabsTrigger>
          <TabsTrigger value="orders" className="gap-1.5">
            <FileSpreadsheet className="size-3.5" />
            Siparişler
          </TabsTrigger>
          <TabsTrigger value="waybills" className="gap-1.5">
            <Truck className="size-3.5" />
            İrsaliye & Kısmi Faturalandırma
          </TabsTrigger>
        </TabsList>

        <TabsContent value="quotes" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Satış Teklifi (Maliyet & Kâr Analizli)</CardTitle>
              <CardDescription>Ürün bazlı maliyet ve satış kâr oranını görerek teklif hazırlayın.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddQuote} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Input value={quoteNo} onChange={(e) => setQuoteNo(e.target.value)} placeholder="Teklif No" required />
                <Select value={quoteCp} onValueChange={setQuoteCp}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cari" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={quoteProduct} onValueChange={handleSelectQuoteProduct}>
                  <SelectTrigger>
                    <SelectValue placeholder="Ürün" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  value={quoteQty}
                  onChange={(e) => setQuoteQty(e.target.value)}
                  placeholder="Adet"
                />
                <Input
                  type="number"
                  step="0.01"
                  value={quoteCost}
                  onChange={(e) => setQuoteCost(e.target.value)}
                  placeholder="Birim Maliyet"
                />
                <Input
                  type="number"
                  step="0.01"
                  value={quotePrice}
                  onChange={(e) => setQuotePrice(e.target.value)}
                  placeholder="Satış Fiyatı"
                />
                <div className="space-y-1">
                  <Label className="text-caption">Geçerlilik Tarihi</Label>
                  <Input type="date" value={quoteValid} onChange={(e) => setQuoteValid(e.target.value)} />
                </div>
                <div className="flex items-end md:col-span-5">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    Teklif Oluştur
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Teklif Listesi & Kârlılık Filtresi</CardTitle>
                <CardDescription>Onaylanan teklifleri tek tıkla faturaya dönüştürebilirsiniz.</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Label className="text-caption whitespace-nowrap">Min. Kâr %:</Label>
                <Input
                  type="number"
                  className="w-24"
                  value={minMarginFilter}
                  onChange={(e) => setMinMarginFilter(e.target.value)}
                />
                <ExportToolbar
                  title="Satış Teklifleri Listesi"
                  fileName="teklifler"
                  columns={["Teklif No", "Cari", "Geçerlilik", "Maliyet", "Toplam", "Kâr %"]}
                  rows={filteredQuotes.map((q) => [
                    q.quoteNumber,
                    q.counterpartyName,
                    q.validUntil,
                    q.totalCost.toFixed(2),
                    q.totalAmount.toFixed(2),
                    `%${q.profitMarginPct.toFixed(1)}`,
                  ])}
                />
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Teklif No</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead>Geçerlilik</TableHead>
                    <TableHead className="text-right">Maliyet</TableHead>
                    <TableHead className="text-right">Toplam</TableHead>
                    <TableHead className="text-right">Kâr %</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">Aksiyon</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredQuotes.map((q) => {
                    const meta = QUOTE_META[q.status];
                    return (
                      <TableRow key={q.id}>
                        <TableCell className="font-mono font-medium">{q.quoteNumber}</TableCell>
                        <TableCell>{q.counterpartyName}</TableCell>
                        <TableCell className="text-caption font-mono">{q.validUntil}</TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={q.totalCost} />
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={q.totalAmount} />
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          %{q.profitMarginPct.toFixed(1)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                          {q.rejectionReason ? (
                            <Typography variant="caption" className="block">
                              Ret: {q.rejectionReason}
                            </Typography>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {q.status === "SENT" || q.status === "DRAFT" ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isPending}
                                  onClick={() => onQuoteDecision(q.id, "APPROVED")}
                                >
                                  <CheckCircle2 className="size-3.5" />
                                  Onayla
                                </Button>
                                <Input
                                  placeholder="Ret nedeni"
                                  className="text-caption h-8 w-28"
                                  value={rejectReasons[q.id] ?? ""}
                                  onChange={(e) => setRejectReasons((prev) => ({ ...prev, [q.id]: e.target.value }))}
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={isPending}
                                  onClick={() => onQuoteDecision(q.id, "REJECTED")}
                                >
                                  <XCircle className="size-3.5" />
                                  Reddet
                                </Button>
                              </>
                            ) : null}
                            {q.status === "APPROVED" ? (
                              <Button type="button" size="sm" disabled={isPending} onClick={() => onConvertQuote(q.id)}>
                                Faturaya Dönüştür
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Alınan / Verilen Sipariş Oluştur</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddOrder} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Input value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="Sipariş No" required />
                <Select value={orderDir} onValueChange={(v) => setOrderDir(v as TradeDirection)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SALES">Alınan Sipariş (Satış)</SelectItem>
                    <SelectItem value="PURCHASE">Verilen Sipariş (Alış)</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={orderCp} onValueChange={setOrderCp}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cari" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={orderProduct} onValueChange={setOrderProduct}>
                  <SelectTrigger>
                    <SelectValue placeholder="Ürün" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                  placeholder="Miktar"
                />
                <Input
                  type="number"
                  step="0.01"
                  value={orderPrice}
                  onChange={(e) => setOrderPrice(e.target.value)}
                  placeholder="Birim Fiyat"
                />
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  Siparişi Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sipariş Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sipariş No</TableHead>
                    <TableHead>Yön</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((ord) => (
                    <TableRow key={ord.id}>
                      <TableCell className="font-mono font-medium">{ord.orderNumber}</TableCell>
                      <TableCell>{ord.direction === "SALES" ? "Alınan (Satış)" : "Verilen (Alış)"}</TableCell>
                      <TableCell>{ord.counterpartyName}</TableCell>
                      <TableCell className="text-caption font-mono">{ord.orderDate}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={ord.totalAmount} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={ord.status} tone="info" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="waybills" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Satış / Alış İrsaliyesi</CardTitle>
              <CardDescription>Sevkiyat veya mal kabul kaydı stokları anında günceller.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddWaybill} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Input value={wbNo} onChange={(e) => setWbNo(e.target.value)} placeholder="İrsaliye No" required />
                <Select value={wbDir} onValueChange={(v) => setWbDir(v as TradeDirection)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SALES">Satış İrsaliyesi</SelectItem>
                    <SelectItem value="PURCHASE">Alış İrsaliyesi (Mal Kabul)</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={wbCp} onValueChange={setWbCp}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cari" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={wbProduct} onValueChange={setWbProduct}>
                  <SelectTrigger>
                    <SelectValue placeholder="Stok" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  value={wbQty}
                  onChange={(e) => setWbQty(e.target.value)}
                  placeholder="Sevk Adedi"
                />
                <Input
                  type="number"
                  step="0.01"
                  value={wbPrice}
                  onChange={(e) => setWbPrice(e.target.value)}
                  placeholder="Birim Fiyat"
                />
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  İrsaliyeyi Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>İrsaliyeler & Kısmi Faturalandırma</CardTitle>
              <CardDescription>
                Sevk edilen kalemleri kısmen veya tamamen faturalandırın (Sevk / Faturalanan / Bekleyen).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>İrsaliye No</TableHead>
                    <TableHead>Yön</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead>Kalemler (Sevk / Faturalanan / Bekleyen)</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">Faturalandır</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {waybills.map((wb) => {
                    const meta = WAYBILL_META[wb.status];
                    return (
                      <TableRow key={wb.id}>
                        <TableCell className="font-mono font-medium">{wb.waybillNumber}</TableCell>
                        <TableCell>{wb.direction === "SALES" ? "Satış Sevkiyat" : "Alış Mal Kabul"}</TableCell>
                        <TableCell>{wb.counterpartyName}</TableCell>
                        <TableCell>
                          <div className="text-caption space-y-1">
                            {wb.items.map((it) => {
                              const pending = it.shippedQty - it.invoicedQty;
                              return (
                                <div key={it.id} className="flex items-center gap-2">
                                  <span className="font-medium">{it.productName}:</span>
                                  <span className="font-mono">
                                    Sevk {it.shippedQty} / Fat. {it.invoicedQty} / Bekleyen {pending}
                                  </span>
                                  {pending > 0 ? (
                                    <Input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={pending}
                                      className="text-caption h-7 w-20"
                                      value={partialQtyMap[it.id] ?? String(pending)}
                                      onChange={(e) =>
                                        setPartialQtyMap((prev) => ({ ...prev, [it.id]: e.target.value }))
                                      }
                                    />
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                        <TableCell className="text-right">
                          {wb.status !== "INVOICED" ? (
                            <Button type="button" size="sm" disabled={isPending} onClick={() => onPartialInvoice(wb)}>
                              Kısmi/Tam Faturala
                            </Button>
                          ) : (
                            <Typography variant="caption">Tamamlandı</Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

import { Fragment, useCallback, useEffect, useMemo, useState, useTransition } from "react";

import { ChevronDown, ChevronRight, FileCheck2, HandCoins, Loader2, Pencil, Plus, Users } from "lucide-react";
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
import { buildStatement } from "@/lib/accounting/counterparty-ledger";
import { localIsoDate } from "@/lib/dates";

import {
  createCounterpartyAction,
  createCounterpartySettlementAction,
  createReconciliationAction,
  getCounterpartyStatementAction,
} from "./actions";
import { AgingCard } from "./aging-card";
import { CounterpartyEditDialog } from "./counterparty-edit-dialog";

function fmtShortDate(d: Date) {
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);
}

export interface CounterpartyRow {
  id: string;
  code: string;
  name: string;
  type: "CUSTOMER" | "SUPPLIER" | "BOTH";
  currency: string;
  taxOffice: string;
  taxNumber: string;
  email: string;
  phone: string;
  address: string;
  isActive: boolean;
  balance: number;
}

/** Ekstre kaydı; tutarlar carinin dövizinde. */
export interface StatementEntry {
  id: string;
  counterpartyId: string;
  dateIso: string;
  order: number;
  documentNo: string;
  description: string;
  debit: number;
  credit: number;
  items?: Array<{
    productName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
    currency: string;
  }>;
}

export interface AgingView {
  notDue: number;
  days1to30: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  overdue: number;
  total: number;
}

export interface ReconciliationRow {
  id: string;
  counterpartyName: string;
  period: string;
  ourBalance: number;
  reportedBalance: number;
  difference: number;
  documentNo: string | null;
  status: "PENDING" | "MATCHED" | "DISPUTED";
}

interface CrmWorkspaceProps {
  counterparties: CounterpartyRow[];
  cashRegisters: Array<{ id: string; name: string; currency: string }>;
  bankAccounts: Array<{ id: string; bankName: string; currency: string }>;
  openInvoices: Array<{
    id: string;
    invoiceNumber: string;
    counterpartyId: string;
    type: "SALES" | "PURCHASE" | "SALES_RETURN" | "PURCHASE_RETURN";
    currency: string;
    remaining: number;
  }>;
  /** İlk açılışta seçili carinin ekstresi; diğer cariler seçildikçe sunucudan yüklenir. */
  initialStatement: { counterpartyId: string; entries: StatementEntry[] };
  aging: Record<string, AgingView>;
  reconciliations: ReconciliationRow[];
}

const TYPE_LABEL: Record<CounterpartyRow["type"], { label: string; tone: StatusTone }> = {
  CUSTOMER: { label: "Müşteri", tone: "info" },
  SUPPLIER: { label: "Tedarikçi", tone: "warning" },
  BOTH: { label: "Karma", tone: "muted" },
};

const RECON_META: Record<ReconciliationRow["status"], { label: string; tone: StatusTone }> = {
  PENDING: { label: "Bekliyor", tone: "warning" },
  MATCHED: { label: "Mutabık", tone: "success" },
  DISPUTED: { label: "Fark Var", tone: "destructive" },
};

export function CrmWorkspace({
  counterparties,
  cashRegisters,
  bankAccounts,
  openInvoices,
  initialStatement,
  aging,
  reconciliations,
}: CrmWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"CUSTOMER" | "SUPPLIER" | "BOTH">("CUSTOMER");
  const [currency, setCurrency] = useState<"TRY" | "USD" | "EUR">("TRY");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const activeCounterparties = useMemo(() => counterparties.filter((c) => c.isActive), [counterparties]);
  const [editing, setEditing] = useState<CounterpartyRow | null>(null);
  const [settleCpId, setSettleCpId] = useState(activeCounterparties[0]?.id ?? "");
  const [settleDir, setSettleDir] = useState<"COLLECTION" | "PAYMENT">("COLLECTION");
  const [settleMethod, setSettleMethod] = useState<"CASH" | "EFT_WIRE" | "CREDIT_CARD">("CASH");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleCashId, setSettleCashId] = useState(cashRegisters[0]?.id ?? "");
  const [settleBankId, setSettleBankId] = useState(bankAccounts[0]?.id ?? "");
  const [settleInvoiceId, setSettleInvoiceId] = useState("");
  const [settleDesc, setSettleDesc] = useState("");

  const [selectedStatementCp, setSelectedStatementCp] = useState(initialStatement.counterpartyId);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [statement, setStatement] = useState(initialStatement);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementError, setStatementError] = useState<string | null>(null);

  const loadStatement = useCallback(async (counterpartyId: string) => {
    if (!counterpartyId) return;
    setStatementLoading(true);
    setStatementError(null);
    try {
      const res = await getCounterpartyStatementAction(counterpartyId);
      if (res.ok) setStatement({ counterpartyId, entries: res.entries });
      else setStatementError(res.error);
    } catch {
      setStatementError("Ekstre yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.");
    } finally {
      setStatementLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedStatementCp && selectedStatementCp !== statement.counterpartyId) {
      void loadStatement(selectedStatementCp);
    }
  }, [selectedStatementCp, statement.counterpartyId, loadStatement]);

  const [reconCpId, setReconCpId] = useState(counterparties[0]?.id ?? "");
  const [reconStart, setReconStart] = useState(localIsoDate(new Date(new Date().getFullYear(), 0, 1)));
  const [reconEnd, setReconEnd] = useState(localIsoDate());
  const [reconReported, setReconReported] = useState("0");
  const [reconDoc, setReconDoc] = useState("");
  const [reconStatus, setReconStatus] = useState<"PENDING" | "MATCHED" | "DISPUTED">("MATCHED");

  const statementCp = counterparties.find((c) => c.id === selectedStatementCp);
  const filteredStatements = useMemo(() => {
    const list = statement.counterpartyId === selectedStatementCp ? statement.entries : [];
    const byId = new Map(list.map((e) => [e.id, e]));
    return buildStatement(list.map((e) => ({ ...e, date: new Date(e.dateIso) }))).map((row) => ({
      ...row,
      date: fmtShortDate(row.date),
      debit: row.debit.toNumber(),
      credit: row.credit.toNumber(),
      runningBalance: row.balance.toNumber(),
      items: byId.get(row.id)?.items,
    }));
  }, [statement, selectedStatementCp]);
  const statementAging = aging[selectedStatementCp];

  const settleCp = counterparties.find((c) => c.id === settleCpId);
  const settleCurrency = (settleCp?.currency ?? "TRY") as "TRY" | "USD" | "EUR";
  const cpInvoices = useMemo(
    () => openInvoices.filter((inv) => inv.counterpartyId === settleCpId && inv.currency === settleCurrency),
    [openInvoices, settleCpId, settleCurrency],
  );
  const cashOptions = cashRegisters.filter((c) => c.currency === settleCurrency);
  const bankOptions = bankAccounts.filter((b) => b.currency === settleCurrency);
  // Seçili kasa/banka carinin dövizinde değilse ilk uygun hesaba düşülür.
  const effectiveCashId = cashOptions.some((c) => c.id === settleCashId) ? settleCashId : (cashOptions[0]?.id ?? "");
  const effectiveBankId = bankOptions.some((b) => b.id === settleBankId) ? settleBankId : (bankOptions[0]?.id ?? "");

  function onAddCounterparty(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCounterpartyAction({ code, name, type, currency, email, phone });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Cari kart oluşturuldu.");
      setCode("");
      setName("");
      setEmail("");
      setPhone("");
    });
  }

  function onSubmitSettlement(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCounterpartySettlementAction({
        counterpartyId: settleCpId,
        direction: settleDir,
        method: settleMethod,
        amount: Number(settleAmount),
        currency: settleCurrency,
        cashRegisterId: settleMethod === "CASH" ? effectiveCashId : undefined,
        bankAccountId: settleMethod !== "CASH" ? effectiveBankId : undefined,
        invoiceId: settleInvoiceId || undefined,
        description: settleDesc,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Tahsilat / ödeme kaydedildi.");
      if (settleCpId === selectedStatementCp) void loadStatement(settleCpId);
      setSettleAmount("");
      setSettleDesc("");
      setSettleInvoiceId("");
    });
  }

  function onSubmitReconciliation(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createReconciliationAction({
        counterpartyId: reconCpId,
        periodStart: reconStart,
        periodEnd: reconEnd,
        reportedBalance: Number(reconReported),
        documentNo: reconDoc,
        status: reconStatus,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Cari mutabakatı kaydedildi.");
      setReconDoc("");
    });
  }

  function toggleExpand(id: string) {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  // Toplamlar yalnız TL carilerden: farklı dövizdeki bakiyeler kur olmadan toplanamaz.
  const tryCounterparties = counterparties.filter((c) => c.currency === "TRY");
  const totalReceivable = tryCounterparties.filter((c) => c.balance > 0).reduce((s, c) => s + c.balance, 0);
  const totalPayable = tryCounterparties.filter((c) => c.balance < 0).reduce((s, c) => s + Math.abs(c.balance), 0);
  const foreignCount = counterparties.length - tryCounterparties.length;

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Cari Hesaplar"
        description="Müşteri ve tedarikçi kartları, kasa/banka zorunlu tahsilat & ödeme, yürüyen bakiyeli ekstre ve mutabakat."
        badge={<StatusBadge label={`${activeCounterparties.length} aktif cari`} tone="info" />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Toplam Alacak</Typography>
            <CardTitle>
              <MoneyText amount={totalReceivable} tone="positive" size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Toplam Borç</Typography>
            <CardTitle>
              <MoneyText amount={-totalPayable} tone="negative" size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">
              Net Cari Bakiye (TL){foreignCount > 0 ? ` · ${foreignCount} dövizli cari hariç` : ""}
            </Typography>
            <CardTitle>
              <MoneyText amount={totalReceivable - totalPayable} tone="auto" size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="cards" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="cards" className="gap-1.5">
            <Users className="size-3.5" />
            Cari Kartları
          </TabsTrigger>
          <TabsTrigger value="settlement" className="gap-1.5">
            <HandCoins className="size-3.5" />
            Tahsilat & Ödeme
          </TabsTrigger>
          <TabsTrigger value="statement">Hesap Ekstresi</TabsTrigger>
          <TabsTrigger value="reconciliation" className="gap-1.5">
            <FileCheck2 className="size-3.5" />
            Mutabakatlar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cards" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Cari Kart Aç</CardTitle>
              <CardDescription>Müşteri, tedarikçi veya karma cari hesap tanımlayın.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddCounterparty} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Input
                  placeholder="Kod (boşsa otomatik)"
                  aria-label="Cari kodu"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <Input
                  placeholder="Unvan / Firma Adı"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="md:col-span-2"
                  required
                />
                <Select value={type} onValueChange={(v) => setType(v as "CUSTOMER" | "SUPPLIER" | "BOTH")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CUSTOMER">Müşteri</SelectItem>
                    <SelectItem value="SUPPLIER">Tedarikçi</SelectItem>
                    <SelectItem value="BOTH">Karma</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={currency} onValueChange={(v) => setCurrency(v as "TRY" | "USD" | "EUR")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRY">TRY</SelectItem>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Telefon" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input
                  type="email"
                  placeholder="E-posta"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="md:col-span-2"
                />
                <Button type="submit" disabled={isPending} className="md:col-span-4">
                  <Plus className="size-4" />
                  Cari Kart Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cari Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kod</TableHead>
                    <TableHead>Unvan</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>İletişim</TableHead>
                    <TableHead className="text-right">Bakiye</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {counterparties.map((cp) => {
                    const meta = TYPE_LABEL[cp.type];
                    return (
                      <TableRow key={cp.id}>
                        <TableCell className="text-caption font-mono">{cp.code}</TableCell>
                        <TableCell className="font-medium">
                          {cp.name}
                          {cp.isActive ? null : <StatusBadge label="Pasif" tone="muted" className="ml-2" />}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                        <TableCell className="text-muted-foreground text-caption">
                          {cp.phone || cp.email || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={cp.balance} currency={cp.currency} tone="auto" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(cp)}>
                            <Pencil className="size-3.5" />
                            Düzenle
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settlement">
          <Card>
            <CardHeader>
              <CardTitle>Cari Tahsilat & Ödeme</CardTitle>
              <CardDescription>
                Nakit işlemler için Kasa, EFT/Havale/Kredi Kartı işlemleri için Banka hesabı seçimi zorunludur.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmitSettlement} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label>Cari Hesap</Label>
                  <Select value={settleCpId} onValueChange={setSettleCpId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Cari seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeCounterparties.map((cp) => (
                        <SelectItem key={cp.id} value={cp.id}>
                          {cp.code} — {cp.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>İşlem Türü</Label>
                  <Select value={settleDir} onValueChange={(v) => setSettleDir(v as "COLLECTION" | "PAYMENT")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COLLECTION">Cari Tahsilat (Giriş)</SelectItem>
                      <SelectItem value="PAYMENT">Cari Ödeme (Çıkış)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Ödeme Yöntemi</Label>
                  <Select
                    value={settleMethod}
                    onValueChange={(v) => setSettleMethod(v as "CASH" | "EFT_WIRE" | "CREDIT_CARD")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CASH">Nakit (Kasa Zorunlu)</SelectItem>
                      <SelectItem value="EFT_WIRE">EFT / Havale (Banka Zorunlu)</SelectItem>
                      <SelectItem value="CREDIT_CARD">Kredi Kartı (Banka Zorunlu)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {settleMethod === "CASH" ? (
                  <div className="space-y-1">
                    <Label>Kasa Seçimi</Label>
                    <Select value={effectiveCashId} onValueChange={setSettleCashId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Kasa seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {cashOptions.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label>Banka Hesabı Seçimi</Label>
                    <Select value={effectiveBankId} onValueChange={setSettleBankId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Banka seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {bankOptions.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.bankName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1">
                  <Label>Tutar ({settleCurrency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Bağlı Fatura (Opsiyonel)</Label>
                  <Select value={settleInvoiceId} onValueChange={setSettleInvoiceId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Bağımsız işlem" />
                    </SelectTrigger>
                    <SelectContent>
                      {cpInvoices.map((inv) => (
                        <SelectItem key={inv.id} value={inv.id}>
                          {inv.invoiceNumber} (Kalan: {inv.remaining.toFixed(2)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label>Açıklama</Label>
                  <Input
                    placeholder="Makbuz / dekont açıklaması"
                    value={settleDesc}
                    onChange={(e) => setSettleDesc(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={isPending} className="w-full">
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    İşlemi Kaydet
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="statement" className="space-y-4">
          {statementAging ? <AgingCard aging={statementAging} currency={statementCp?.currency ?? "TRY"} /> : null}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Cari Hesap Ekstresi</CardTitle>
                <CardDescription>Borç/Alacak/Bakiye yürüyen toplamı ve fatura alt kalemleri.</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={selectedStatementCp} onValueChange={setSelectedStatementCp}>
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="Cari seçiniz" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((cp) => (
                      <SelectItem key={cp.id} value={cp.id}>
                        {cp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <ExportToolbar
                  title="Cari Hesap Ekstresi"
                  subtitle={counterparties.find((c) => c.id === selectedStatementCp)?.name}
                  fileName="cari-hesap-ekstresi"
                  defaultEmail={counterparties.find((c) => c.id === selectedStatementCp)?.email ?? ""}
                  columns={["Tarih", "Belge No", "Açıklama", "Borç", "Alacak", "Bakiye"]}
                  rows={filteredStatements.map((r) => [
                    r.date,
                    r.documentNo,
                    r.description,
                    r.debit.toFixed(2),
                    r.credit.toFixed(2),
                    r.runningBalance.toFixed(2),
                  ])}
                />
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>Tarih</TableHead>
                    <TableHead>Belge No</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="text-right">Borç</TableHead>
                    <TableHead className="text-right">Alacak</TableHead>
                    <TableHead className="text-right">Yürüyen Bakiye</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody aria-busy={statementLoading}>
                  {statementLoading || statementError || filteredStatements.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center">
                        {statementLoading ? (
                          <span className="text-muted-foreground inline-flex items-center gap-2">
                            <Loader2 className="size-4 animate-spin" /> Ekstre yükleniyor…
                          </span>
                        ) : statementError ? (
                          <span className="text-destructive">{statementError}</span>
                        ) : (
                          <span className="text-muted-foreground">Bu cari için hareket bulunmuyor.</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {(statementLoading ? [] : filteredStatements).map((row) => {
                    const hasItems = Boolean(row.items && row.items.length > 0);
                    const expanded = expandedIds.includes(row.id);
                    return (
                      <Fragment key={row.id}>
                        <TableRow key={row.id}>
                          <TableCell>
                            {hasItems ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => toggleExpand(row.id)}
                                aria-label="Fatura kalemlerini aç"
                              >
                                {expanded ? (
                                  <ChevronDown className="size-3.5" />
                                ) : (
                                  <ChevronRight className="size-3.5" />
                                )}
                              </Button>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-caption font-mono">{row.date}</TableCell>
                          <TableCell className="text-caption font-mono">{row.documentNo}</TableCell>
                          <TableCell>{row.description}</TableCell>
                          <TableCell className="text-right">
                            <MoneyText amount={row.debit} currency={statementCp?.currency} />
                          </TableCell>
                          <TableCell className="text-right">
                            <MoneyText amount={row.credit} currency={statementCp?.currency} />
                          </TableCell>
                          <TableCell className="text-right">
                            <MoneyText amount={row.runningBalance} currency={statementCp?.currency} tone="auto" />
                          </TableCell>
                        </TableRow>
                        {expanded && row.items ? (
                          <TableRow key={`${row.id}-items`} className="bg-muted/30">
                            <TableCell colSpan={7} className="p-3">
                              <div className="text-caption space-y-1">
                                <Typography variant="label">Fatura Alt Kalemleri</Typography>
                                {row.items.map((item, idx) => (
                                  <div
                                    key={`${row.id}-${idx}`}
                                    className="border-border/50 flex justify-between border-b py-1"
                                  >
                                    <span>
                                      {item.productName} ({item.quantity} {item.unit} × {item.unitPrice.toFixed(2)})
                                    </span>
                                    <MoneyText amount={item.lineTotal} currency={item.currency} />
                                  </div>
                                ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Cari Mutabakat Kaydı</CardTitle>
              <CardDescription>Sistem bakiyesi ile karşı tarafın bildirdiği bakiye farkını kaydedin.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmitReconciliation} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Select value={reconCpId} onValueChange={setReconCpId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cari seçin" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((cp) => (
                      <SelectItem key={cp.id} value={cp.id}>
                        {cp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="date" value={reconStart} onChange={(e) => setReconStart(e.target.value)} required />
                <Input type="date" value={reconEnd} onChange={(e) => setReconEnd(e.target.value)} required />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Karşı Taraf Bakiye"
                  value={reconReported}
                  onChange={(e) => setReconReported(e.target.value)}
                  required
                />
                <Input placeholder="Dayanak Belge No" value={reconDoc} onChange={(e) => setReconDoc(e.target.value)} />
                <Select
                  value={reconStatus}
                  onValueChange={(v) => setReconStatus(v as "PENDING" | "MATCHED" | "DISPUTED")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MATCHED">Mutabık</SelectItem>
                    <SelectItem value="PENDING">Bekliyor</SelectItem>
                    <SelectItem value="DISPUTED">Fark Var</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  Mutabakatı Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mutabakat Geçmişi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cari</TableHead>
                    <TableHead>Dönem</TableHead>
                    <TableHead>Belge No</TableHead>
                    <TableHead className="text-right">Bizim Bakiye</TableHead>
                    <TableHead className="text-right">Bildirilen</TableHead>
                    <TableHead className="text-right">Fark</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reconciliations.map((rec) => {
                    const meta = RECON_META[rec.status];
                    return (
                      <TableRow key={rec.id}>
                        <TableCell className="font-medium">{rec.counterpartyName}</TableCell>
                        <TableCell className="text-caption font-mono">{rec.period}</TableCell>
                        <TableCell className="text-caption font-mono">{rec.documentNo ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={rec.ourBalance} />
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={rec.reportedBalance} />
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={rec.difference} tone="auto" />
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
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

      <CounterpartyEditDialog counterparty={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";

import { ArrowLeftRight, Building, Coins, CreditCard, Loader2, Plus, RefreshCw, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";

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
import type { ChequeStatus } from "@/generated/prisma/client";
import { allowedChequeActions, CHEQUE_ACTION_LABEL, type ChequeAction } from "@/lib/accounting/cheque-rules";
import { localIsoDate } from "@/lib/dates";

import {
  createBankAccountAction,
  createCashRegisterAction,
  createChequeAction,
  createExpenseAction,
  createFinancialTxAction,
  reverseFinancialTxAction,
  syncTcmbRatesAction,
  upsertManualRateAction,
} from "./actions";
import { ChequeActionDialog } from "./cheque-action-dialog";

export interface CashRow {
  id: string;
  name: string;
  currency: string;
  balance: number;
}

export interface BankRow {
  id: string;
  bankName: string;
  branch: string | null;
  iban: string | null;
  currency: string;
  balance: number;
}

export interface TxRow {
  id: string;
  type: string;
  method: string;
  amount: number;
  currency: string;
  accountLabel: string;
  description: string | null;
  transactionDate: string;
  isReversed: boolean;
}

export interface ChequeRow {
  id: string;
  direction: "PORTFOLIO" | "GIVEN";
  chequeNumber: string;
  bankName: string;
  dueDate: string;
  amount: number;
  currency: string;
  status: ChequeStatus;
  counterpartyName: string | null;
}

export interface ExpenseRow {
  id: string;
  categoryName: string;
  title: string;
  amount: number;
  currency: string;
  expenseDate: string;
  paymentMethod: string;
}

export interface RateRow {
  id: string;
  currencyCode: string;
  buyingRate: number;
  sellingRate: number;
  effectiveDate: string;
  source: string;
}

interface FinanceWorkspaceProps {
  cashRegisters: CashRow[];
  bankAccounts: BankRow[];
  transactions: TxRow[];
  cheques: ChequeRow[];
  expenses: ExpenseRow[];
  expenseCategories: Array<{ id: string; name: string }>;
  counterparties: Array<{ id: string; name: string; currency: string }>;
  rates: RateRow[];
}

const CHEQUE_STATUS_META: Record<ChequeStatus, { label: string; tone: StatusTone }> = {
  IN_PORTFOLIO: { label: "Portföyde", tone: "info" },
  ENDORSED: { label: "Ciro Edildi", tone: "warning" },
  COLLECTED: { label: "Tahsil Edildi", tone: "success" },
  BOUNCED: { label: "Karşılıksız", tone: "destructive" },
  PAID: { label: "Ödendi", tone: "success" },
};

const TX_LABEL: Record<string, string> = {
  CASH_IN: "Kasa Giriş",
  CASH_OUT: "Kasa Çıkış",
  BANK_IN: "Banka Giriş",
  BANK_OUT: "Banka Çıkış",
  TRANSFER: "Virman / Transfer",
  COLLECTION: "Cari Tahsilat",
  PAYMENT: "Cari Ödeme",
  EXPENSE: "Şirket Gideri",
};

export function FinanceWorkspace({
  cashRegisters,
  bankAccounts,
  transactions,
  cheques,
  expenses,
  expenseCategories,
  counterparties,
  rates,
}: FinanceWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [cashName, setCashName] = useState("");
  const [cashCurrency, setCashCurrency] = useState<"TRY" | "USD" | "EUR">("TRY");
  const [cashOpening, setCashOpening] = useState("0");

  const [bankName, setBankName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [bankIban, setBankIban] = useState("");
  const [bankCurrency, setBankCurrency] = useState<"TRY" | "USD" | "EUR">("TRY");
  const [bankOpening, setBankOpening] = useState("0");

  const [txType, setTxType] = useState<"CASH_IN" | "CASH_OUT" | "BANK_IN" | "BANK_OUT" | "TRANSFER">("TRANSFER");
  const [txAmount, setTxAmount] = useState("");
  const [txCurrency, setTxCurrency] = useState<"TRY" | "USD" | "EUR">("TRY");
  const [txSrcCash, setTxSrcCash] = useState(cashRegisters[0]?.id ?? "");
  const [txSrcBank, setTxSrcBank] = useState(bankAccounts[0]?.id ?? "");
  // Virman: tek kaynak ve tek hedef ("cash:<id>" | "bank:<id>").
  const [transferSrc, setTransferSrc] = useState(cashRegisters[0] ? `cash:${cashRegisters[0].id}` : "");
  const [transferDst, setTransferDst] = useState(bankAccounts[0] ? `bank:${bankAccounts[0].id}` : "");
  const treasuryOptions = [
    ...cashRegisters.map((c) => ({ value: `cash:${c.id}`, label: `Kasa · ${c.name} (${c.currency})` })),
    ...bankAccounts.map((b) => ({ value: `bank:${b.id}`, label: `Banka · ${b.bankName} (${b.currency})` })),
  ];
  const [txDesc, setTxDesc] = useState("");

  const [chequeDir, setChequeDir] = useState<"PORTFOLIO" | "GIVEN">("PORTFOLIO");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeDue, setChequeDue] = useState(localIsoDate());
  const [chequeAmount, setChequeAmount] = useState("");
  const [chequeCounterparty, setChequeCounterparty] = useState("");
  const [chequeTarget, setChequeTarget] = useState<{ cheque: ChequeRow; action: ChequeAction } | null>(null);

  const [expCatId, setExpCatId] = useState(expenseCategories[0]?.id ?? "");
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(localIsoDate());
  const [expMethod, setExpMethod] = useState<"CASH" | "EFT_WIRE" | "CREDIT_CARD">("CASH");
  const [expCashId, setExpCashId] = useState(cashRegisters[0]?.id ?? "");
  const [expBankId, setExpBankId] = useState(bankAccounts[0]?.id ?? "");

  const [manualCode, setManualCode] = useState<"USD" | "EUR" | "GBP">("USD");
  const [manualBuy, setManualBuy] = useState("");
  const [manualSell, setManualSell] = useState("");

  const totalCashTry = cashRegisters.filter((c) => c.currency === "TRY").reduce((sum, c) => sum + c.balance, 0);
  const totalBankTry = bankAccounts.filter((b) => b.currency === "TRY").reduce((sum, b) => sum + b.balance, 0);
  const portfolioChequesTry = cheques
    .filter((c) => c.direction === "PORTFOLIO" && c.status === "IN_PORTFOLIO" && c.currency === "TRY")
    .reduce((sum, c) => sum + c.amount, 0);
  const totalExpenseTry = expenses.filter((e) => e.currency === "TRY").reduce((sum, e) => sum + e.amount, 0);

  function onAddCash(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCashRegisterAction({
        name: cashName,
        currency: cashCurrency,
        openingBalance: Number(cashOpening || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Kasa eklendi.");
      setCashName("");
      setCashOpening("0");
    });
  }

  function onAddBank(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBankAccountAction({
        bankName,
        branch: bankBranch,
        iban: bankIban,
        currency: bankCurrency,
        openingBalance: Number(bankOpening || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Banka hesabı eklendi.");
      setBankName("");
      setBankBranch("");
      setBankIban("");
      setBankOpening("0");
    });
  }

  function onSubmitTx(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createFinancialTxAction({
        type: txType,
        amount: Number(txAmount),
        currency: txCurrency,
        ...(txType === "TRANSFER"
          ? {
              cashRegisterId: transferSrc.startsWith("cash:") ? transferSrc.slice(5) : undefined,
              bankAccountId: transferSrc.startsWith("bank:") ? transferSrc.slice(5) : undefined,
              targetCashRegisterId: transferDst.startsWith("cash:") ? transferDst.slice(5) : undefined,
              targetBankAccountId: transferDst.startsWith("bank:") ? transferDst.slice(5) : undefined,
            }
          : {
              cashRegisterId: txType === "CASH_IN" || txType === "CASH_OUT" ? txSrcCash : undefined,
              bankAccountId: txType === "BANK_IN" || txType === "BANK_OUT" ? txSrcBank : undefined,
            }),
        description: txDesc,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Finans hareketi kaydedildi.");
      setTxAmount("");
      setTxDesc("");
    });
  }

  function onReverseTx(id: string) {
    startTransition(async () => {
      const res = await reverseFinancialTxAction(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Hareket geri alındı ve bakiyeler güncellendi.");
    });
  }

  function onAddCheque(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createChequeAction({
        direction: chequeDir,
        chequeNumber: chequeNo,
        bankName: chequeBank,
        dueDate: chequeDue,
        amount: Number(chequeAmount),
        currency: (counterparties.find((c) => c.id === chequeCounterparty)?.currency ?? "TRY") as "TRY" | "USD" | "EUR",
        counterpartyId: chequeCounterparty,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Çek kaydı eklendi.");
      setChequeNo("");
      setChequeBank("");
      setChequeAmount("");
    });
  }

  function onAddExpense(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createExpenseAction({
        categoryId: expCatId,
        title: expTitle,
        amount: Number(expAmount),
        currency: "TRY",
        expenseDate: expDate,
        paymentMethod: expMethod,
        cashRegisterId: expMethod === "CASH" ? expCashId : undefined,
        bankAccountId: expMethod !== "CASH" ? expBankId : undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Gider kaydedildi.");
      setExpTitle("");
      setExpAmount("");
    });
  }

  function onSyncTcmb() {
    startTransition(async () => {
      const res = await syncTcmbRatesAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`TCMB kurları güncellendi (${res.count} para birimi).`);
    });
  }

  function onManualRate(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertManualRateAction({
        currencyCode: manualCode,
        buyingRate: Number(manualBuy),
        sellingRate: Number(manualSell),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Manuel kur kaydedildi.");
      setManualBuy("");
      setManualSell("");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Finans, Kasa, Banka, Çek & Giderler"
        description="Çoklu kasa ve banka hesapları, virman/transferler, çek portföyü, şirket giderleri ve TCMB döviz kurları."
        badge={<StatusBadge label="TL toplamları" tone="info" />}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={onSyncTcmb} disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            TCMB Kurlarını Çek
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Toplam Nakit (TRY)</Typography>
            <CardTitle className="flex items-center justify-between">
              <MoneyText amount={totalCashTry} size="kpi" />
              <Wallet className="text-primary size-4" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Toplam Banka (TRY)</Typography>
            <CardTitle className="flex items-center justify-between">
              <MoneyText amount={totalBankTry} size="kpi" />
              <Building className="text-primary size-4" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Portföydeki Çekler</Typography>
            <CardTitle className="flex items-center justify-between">
              <MoneyText amount={portfolioChequesTry} size="kpi" />
              <CreditCard className="text-primary size-4" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Toplam Giderler</Typography>
            <CardTitle className="flex items-center justify-between">
              <MoneyText amount={-totalExpenseTry} tone="negative" size="kpi" />
              <Coins className="text-destructive size-4" />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="accounts" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="accounts">Kasa & Banka</TabsTrigger>
          <TabsTrigger value="movements">Hareketler & Virman</TabsTrigger>
          <TabsTrigger value="cheques">Çek İşlemleri</TabsTrigger>
          <TabsTrigger value="expenses">Gider Yönetimi</TabsTrigger>
          <TabsTrigger value="rates">Döviz Kurları</TabsTrigger>
        </TabsList>

        <TabsContent value="accounts" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Kasa Hesapları</CardTitle>
              <CardDescription>Nakit tahsilat ve ödemelerde kullanılan aktif kasalar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kasa Adı</TableHead>
                    <TableHead>Döviz</TableHead>
                    <TableHead className="text-right">Güncel Bakiye</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cashRegisters.map((cash) => (
                    <TableRow key={cash.id}>
                      <TableCell className="font-medium">{cash.name}</TableCell>
                      <TableCell>{cash.currency}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={cash.balance} currency={cash.currency} tone="auto" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <form onSubmit={onAddCash} className="border-border grid grid-cols-1 gap-2 border-t pt-4 sm:grid-cols-4">
                <Input
                  placeholder="Yeni kasa adı"
                  value={cashName}
                  onChange={(e) => setCashName(e.target.value)}
                  className="sm:col-span-2"
                  required
                />
                <Select value={cashCurrency} onValueChange={(v) => setCashCurrency(v as "TRY" | "USD" | "EUR")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRY">TRY</SelectItem>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Açılış"
                  value={cashOpening}
                  onChange={(e) => setCashOpening(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={isPending} className="sm:col-span-4">
                  <Plus className="size-4" />
                  Kasa Ekle
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Banka Hesapları</CardTitle>
              <CardDescription>EFT/Havale ve kredi kartı hareketlerinin bağlı olduğu hesaplar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Banka / Şube</TableHead>
                    <TableHead>Döviz</TableHead>
                    <TableHead className="text-right">Bakiye</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bankAccounts.map((bank) => (
                    <TableRow key={bank.id}>
                      <TableCell>
                        <div className="font-medium">{bank.bankName}</div>
                        {bank.iban ? (
                          <div className="text-muted-foreground text-caption font-mono">{bank.iban}</div>
                        ) : null}
                      </TableCell>
                      <TableCell>{bank.currency}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={bank.balance} currency={bank.currency} tone="auto" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <form onSubmit={onAddBank} className="border-border grid grid-cols-1 gap-2 border-t pt-4 sm:grid-cols-2">
                <Input
                  placeholder="Banka adı"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Şube (opsiyonel)"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                />
                <Input placeholder="IBAN (opsiyonel)" value={bankIban} onChange={(e) => setBankIban(e.target.value)} />
                <div className="flex gap-2">
                  <Select value={bankCurrency} onValueChange={(v) => setBankCurrency(v as "TRY" | "USD" | "EUR")}>
                    <SelectTrigger className="w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRY">TRY</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Açılış bakiyesi"
                    value={bankOpening}
                    onChange={(e) => setBankOpening(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" disabled={isPending} className="sm:col-span-2">
                  <Plus className="size-4" />
                  Banka Hesabı Ekle
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight className="text-primary size-4" />
                Para Giriş / Çıkış & Virman İşlemi
              </CardTitle>
              <CardDescription>
                Kasa para giriş/çıkışı, kasa-banka transferi ve bankalar arası virman işlemleri.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmitTx} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label>İşlem Türü</Label>
                  <Select
                    value={txType}
                    onValueChange={(v) => setTxType(v as "CASH_IN" | "CASH_OUT" | "BANK_IN" | "BANK_OUT" | "TRANSFER")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRANSFER">Kasa-Banka / Bankalar Arası Virman</SelectItem>
                      <SelectItem value="CASH_IN">Kasa Para Girişi</SelectItem>
                      <SelectItem value="CASH_OUT">Kasa Para Çıkışı</SelectItem>
                      <SelectItem value="BANK_IN">Banka Para Girişi</SelectItem>
                      <SelectItem value="BANK_OUT">Banka Para Çıkışı</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Tutar</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Döviz</Label>
                  <Select value={txCurrency} onValueChange={(v) => setTxCurrency(v as "TRY" | "USD" | "EUR")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRY">TRY</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(txType === "CASH_IN" || txType === "CASH_OUT") && (
                  <div className="space-y-1">
                    <Label>Kasa</Label>
                    <Select value={txSrcCash} onValueChange={setTxSrcCash}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seçiniz" />
                      </SelectTrigger>
                      <SelectContent>
                        {cashRegisters.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {(txType === "BANK_IN" || txType === "BANK_OUT") && (
                  <div className="space-y-1">
                    <Label>Banka Hesabı</Label>
                    <Select value={txSrcBank} onValueChange={setTxSrcBank}>
                      <SelectTrigger>
                        <SelectValue placeholder="Seçiniz" />
                      </SelectTrigger>
                      <SelectContent>
                        {bankAccounts.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.bankName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {txType === "TRANSFER" && (
                  <>
                    <div className="space-y-1">
                      <Label>Kaynak Hesap</Label>
                      <Select value={transferSrc} onValueChange={setTransferSrc}>
                        <SelectTrigger aria-label="Kaynak hesap">
                          <SelectValue placeholder="Seçiniz" />
                        </SelectTrigger>
                        <SelectContent>
                          {treasuryOptions.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Hedef Hesap</Label>
                      <Select value={transferDst} onValueChange={setTransferDst}>
                        <SelectTrigger aria-label="Hedef hesap">
                          <SelectValue placeholder="Seçiniz" />
                        </SelectTrigger>
                        <SelectContent>
                          {treasuryOptions
                            .filter((o) => o.value !== transferSrc)
                            .map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}

                <div className="space-y-1 md:col-span-2">
                  <Label>Açıklama</Label>
                  <Input
                    placeholder="Örn: Kasadan bankaya nakit yatırma"
                    value={txDesc}
                    onChange={(e) => setTxDesc(e.target.value)}
                    required
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={isPending} className="w-full">
                    İşlemi Kaydet
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Finans Hareket Geçmişi</CardTitle>
              <CardDescription>
                Hatalı kayıtları &ldquo;Geri Al&rdquo; ile iptal edebilirsiniz; ilgili kasa/banka/cari bakiyeleri
                otomatik düzeltilir.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>İşlem</TableHead>
                    <TableHead>Hesap</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((tx) => (
                    <TableRow key={tx.id} className={tx.isReversed ? "opacity-55" : undefined}>
                      <TableCell className="text-caption font-mono whitespace-nowrap">{tx.transactionDate}</TableCell>
                      <TableCell>
                        <StatusBadge
                          label={
                            tx.isReversed ? `${TX_LABEL[tx.type] ?? tx.type} (İptal)` : (TX_LABEL[tx.type] ?? tx.type)
                          }
                          tone={tx.isReversed ? "muted" : "info"}
                        />
                      </TableCell>
                      <TableCell>{tx.accountLabel}</TableCell>
                      <TableCell className="max-w-xs truncate">{tx.description ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={tx.amount} currency={tx.currency} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={tx.isReversed || isPending}
                          onClick={() => onReverseTx(tx.id)}
                        >
                          <RotateCcw className="size-3.5" />
                          Geri Al
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cheques" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Çek Kaydı</CardTitle>
              <CardDescription>
                Alınan çek carinin alacağını, verilen çek tedarikçi borcunu kapatır. Döviz carinin dövizidir.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddCheque} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Select value={chequeDir} onValueChange={(v) => setChequeDir(v as "PORTFOLIO" | "GIVEN")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PORTFOLIO">Alınan (Portföy)</SelectItem>
                    <SelectItem value="GIVEN">Verilen Çek</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Çek No" value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} required />
                <Input
                  placeholder="Banka"
                  value={chequeBank}
                  onChange={(e) => setChequeBank(e.target.value)}
                  required
                />
                <Input type="date" value={chequeDue} onChange={(e) => setChequeDue(e.target.value)} required />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Tutar"
                  value={chequeAmount}
                  onChange={(e) => setChequeAmount(e.target.value)}
                  required
                />
                <Select value={chequeCounterparty} onValueChange={setChequeCounterparty}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cari (zorunlu)" />
                  </SelectTrigger>
                  <SelectContent>
                    {counterparties.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  <Plus className="size-4" />
                  Çek Ekle
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Çek Portföyü</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Çek No</TableHead>
                    <TableHead>Yön</TableHead>
                    <TableHead>Banka</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead>Vade</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="text-right">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cheques.map((ch) => {
                    const meta = CHEQUE_STATUS_META[ch.status];
                    return (
                      <TableRow key={ch.id}>
                        <TableCell className="font-mono font-medium">{ch.chequeNumber}</TableCell>
                        <TableCell>{ch.direction === "PORTFOLIO" ? "Portföy" : "Verilen"}</TableCell>
                        <TableCell>{ch.bankName}</TableCell>
                        <TableCell>{ch.counterpartyName ?? "—"}</TableCell>
                        <TableCell className="text-caption font-mono">{ch.dueDate}</TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={ch.amount} currency={ch.currency} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {allowedChequeActions(ch.direction, ch.status).map((action) => (
                            <Button
                              key={action}
                              type="button"
                              variant="ghost"
                              size="sm"
                              className={action === "BOUNCE" ? "text-destructive" : undefined}
                              disabled={isPending}
                              onClick={() => setChequeTarget({ cheque: ch, action })}
                            >
                              {CHEQUE_ACTION_LABEL[action]}
                            </Button>
                          ))}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expenses" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Operasyonel Gider Ekle</CardTitle>
              <CardDescription>
                Kira, yakıt, iletişim ve diğer şirket giderlerini kasa/banka ile ilişkilendirin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddExpense} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Select value={expCatId} onValueChange={setExpCatId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Gider başlığı"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  required
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Tutar"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  required
                />
                <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} required />
                <Select value={expMethod} onValueChange={(v) => setExpMethod(v as "CASH" | "EFT_WIRE" | "CREDIT_CARD")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Nakit (Kasa)</SelectItem>
                    <SelectItem value="EFT_WIRE">EFT / Havale</SelectItem>
                    <SelectItem value="CREDIT_CARD">Kredi Kartı</SelectItem>
                  </SelectContent>
                </Select>
                {expMethod === "CASH" ? (
                  <Select value={expCashId} onValueChange={setExpCashId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Kasa seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {cashRegisters.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={expBankId} onValueChange={setExpBankId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Banka seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.bankName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  <Plus className="size-4" />
                  Gideri Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Gider Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Başlık</TableHead>
                    <TableHead>Ödeme Yöntemi</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.map((exp) => (
                    <TableRow key={exp.id}>
                      <TableCell className="text-caption font-mono">{exp.expenseDate}</TableCell>
                      <TableCell>
                        <StatusBadge label={exp.categoryName} tone="muted" />
                      </TableCell>
                      <TableCell className="font-medium">{exp.title}</TableCell>
                      <TableCell>{exp.paymentMethod}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={-exp.amount} currency={exp.currency} tone="negative" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rates" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Güncel Döviz Kurları</CardTitle>
              <CardDescription>
                TCMB XML servisi üzerinden çekilen veya manuel tanımlanan günlük kurlar.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Döviz</TableHead>
                    <TableHead>Kaynak</TableHead>
                    <TableHead className="text-right">Alış</TableHead>
                    <TableHead className="text-right">Satış</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rates.map((rate) => (
                    <TableRow key={rate.id}>
                      <TableCell className="text-caption font-mono">{rate.effectiveDate}</TableCell>
                      <TableCell className="font-semibold">{rate.currencyCode}</TableCell>
                      <TableCell>
                        <StatusBadge label={rate.source} tone={rate.source === "TCMB" ? "info" : "muted"} />
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{rate.buyingRate.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{rate.sellingRate.toFixed(4)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Manuel Kur Girişi</CardTitle>
              <CardDescription>Özel anlaşmalı kur veya çevrimdışı çalışma için kur tanımlayın.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onManualRate} className="space-y-3">
                <div className="space-y-1">
                  <Label>Para Birimi</Label>
                  <Select value={manualCode} onValueChange={(v) => setManualCode(v as "USD" | "EUR" | "GBP")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                      <SelectItem value="GBP">GBP</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Alış Kuru</Label>
                  <Input
                    type="number"
                    step="0.0001"
                    placeholder="34.5000"
                    value={manualBuy}
                    onChange={(e) => setManualBuy(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Satış Kuru</Label>
                  <Input
                    type="number"
                    step="0.0001"
                    placeholder="34.6500"
                    value={manualSell}
                    onChange={(e) => setManualSell(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={isPending} className="w-full">
                  Kuru Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ChequeActionDialog
        target={chequeTarget}
        onClose={() => setChequeTarget(null)}
        cashRegisters={cashRegisters}
        bankAccounts={bankAccounts}
        counterparties={counterparties}
      />
    </div>
  );
}

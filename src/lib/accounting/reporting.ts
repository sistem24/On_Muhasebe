import { type DecimalValue, dec, money, type Numeric } from "./money";

/**
 * Yönetim raporları için fatura özetleri. Tutarlar TL karşılığıdır (fatura kuru ile) ve KDV HARİÇTİR
 * (matrah = ara toplam − iskonto). İade faturaları ilgili taraftan düşülür. İptal faturalar dahil edilmez.
 */
export interface ReportInvoice {
  type: "SALES" | "PURCHASE" | "SALES_RETURN" | "PURCHASE_RETURN";
  status: string;
  issueDate: Date;
  subtotal: Numeric;
  discountTotal: Numeric;
  exchangeRate: Numeric;
}

export interface SalesSummary {
  netSales: DecimalValue;
  netPurchases: DecimalValue;
}

function netInTry(inv: ReportInvoice): DecimalValue {
  return money(dec(inv.subtotal).minus(dec(inv.discountTotal)).times(dec(inv.exchangeRate)));
}

function signedContribution(inv: ReportInvoice): { sales: DecimalValue; purchases: DecimalValue } {
  const amount = netInTry(inv);
  const zero = dec(0);
  switch (inv.type) {
    case "SALES":
      return { sales: amount, purchases: zero };
    case "SALES_RETURN":
      return { sales: amount.negated(), purchases: zero };
    case "PURCHASE":
      return { sales: zero, purchases: amount };
    case "PURCHASE_RETURN":
      return { sales: zero, purchases: amount.negated() };
  }
}

export function summarizeInvoices(invoices: ReportInvoice[]): SalesSummary {
  let netSales = dec(0);
  let netPurchases = dec(0);
  for (const inv of invoices) {
    if (inv.status === "CANCELLED" || inv.status === "DRAFT") continue;
    const c = signedContribution(inv);
    netSales = netSales.plus(c.sales);
    netPurchases = netPurchases.plus(c.purchases);
  }
  return { netSales, netPurchases };
}

export interface MonthlyPoint {
  /** yyyy-mm */
  key: string;
  /** Kısa Türkçe ay etiketi (yıl değişiyorsa yılla) */
  label: string;
  sales: number;
  purchases: number;
}

/** Son `months` ayın (bu ay dahil) aylık net satış/alış serisi; boş aylar 0 ile yer alır, sıra kronolojiktir. */
export function monthlySeries(invoices: ReportInvoice[], months = 6, asOf: Date = new Date()): MonthlyPoint[] {
  const keys: { key: string; date: Date }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(asOf.getFullYear(), asOf.getMonth() - i, 1);
    keys.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, date: d });
  }
  const buckets = new Map(keys.map((k) => [k.key, { sales: dec(0), purchases: dec(0) }]));
  for (const inv of invoices) {
    if (inv.status === "CANCELLED" || inv.status === "DRAFT") continue;
    const key = `${inv.issueDate.getFullYear()}-${String(inv.issueDate.getMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const c = signedContribution(inv);
    bucket.sales = bucket.sales.plus(c.sales);
    bucket.purchases = bucket.purchases.plus(c.purchases);
  }
  const spansYears = keys[0]?.date.getFullYear() !== keys.at(-1)?.date.getFullYear();
  const fmt = new Intl.DateTimeFormat("tr-TR", spansYears ? { month: "short", year: "2-digit" } : { month: "short" });
  return keys.map(({ key, date }) => {
    const b = buckets.get(key) ?? { sales: dec(0), purchases: dec(0) };
    return { key, label: fmt.format(date), sales: b.sales.toNumber(), purchases: b.purchases.toNumber() };
  });
}

/** Aylık yönetim verisi (TL, KDV hariç). Patron paneli dönem filtrelemesini bu seri üzerinden yapar. */
export interface MonthFact {
  key: string;
  sales: number;
  purchases: number;
  expenses: number;
  invoiceCount: number;
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-03" anahtarını n ay kaydırır. */
export function shiftMonthKey(key: string, months: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y ?? 0, (m ?? 1) - 1 + months, 1);
  return monthKey(d);
}

/** start..end (dahil) aralığındaki ay anahtarları. */
export function monthKeysBetween(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  let k = startKey;
  for (let guard = 0; k <= endKey && guard < 240; guard++) {
    keys.push(k);
    k = shiftMonthKey(k, 1);
  }
  return keys;
}

export interface RangeComparison {
  current: number;
  previous: number;
  /** Ay ay: aralıktaki her ay ve `shiftMonths` önceki karşılığı */
  rows: { key: string; current: number; previous: number }[];
}

/** Seçilen ay aralığını, `shiftMonths` ay önceki aynı uzunluktaki aralıkla karşılaştırır. */
export function compareRange(
  facts: MonthFact[],
  startKey: string,
  endKey: string,
  shiftMonths: number,
  pick: (f: MonthFact) => number,
): RangeComparison {
  const byKey = new Map(facts.map((f) => [f.key, f]));
  const amountFor = (key: string) => {
    const f = byKey.get(key);
    return f ? pick(f) : 0;
  };
  const rows = monthKeysBetween(startKey, endKey).map((key) => ({
    key,
    current: amountFor(key),
    previous: amountFor(shiftMonthKey(key, -shiftMonths)),
  }));
  const total = (sel: (r: (typeof rows)[number]) => number) =>
    rows.reduce((acc, r) => acc.plus(sel(r)), dec(0)).toNumber();
  return { current: total((r) => r.current), previous: total((r) => r.previous), rows };
}

/** Son `monthsBack` ayın aylık verisi: faturalar (TL, KDV hariç, iadeler düşülmüş) ve TL giderler. */
export function buildMonthFacts(
  invoices: ReportInvoice[],
  expenses: { expenseDate: Date; amount: Numeric; currency: string }[],
  monthsBack = 36,
  asOf: Date = new Date(),
): MonthFact[] {
  const endKey = monthKey(asOf);
  const keys = monthKeysBetween(shiftMonthKey(endKey, -(monthsBack - 1)), endKey);
  const facts = new Map(keys.map((key) => [key, { sales: dec(0), purchases: dec(0), expenses: dec(0), count: 0 }]));
  for (const inv of invoices) {
    if (inv.status === "CANCELLED" || inv.status === "DRAFT") continue;
    const f = facts.get(monthKey(inv.issueDate));
    if (!f) continue;
    const c = signedContribution(inv);
    f.sales = f.sales.plus(c.sales);
    f.purchases = f.purchases.plus(c.purchases);
    f.count += 1;
  }
  for (const e of expenses) {
    if (e.currency !== "TRY") continue;
    const f = facts.get(monthKey(e.expenseDate));
    if (f) f.expenses = f.expenses.plus(dec(e.amount));
  }
  return keys.map((key) => {
    const f = facts.get(key) ?? { sales: dec(0), purchases: dec(0), expenses: dec(0), count: 0 };
    return {
      key,
      sales: f.sales.toNumber(),
      purchases: f.purchases.toNumber(),
      expenses: money(f.expenses).toNumber(),
      invoiceCount: f.count,
    };
  });
}

/** KDV özeti için fatura (tutarlar fatura dövizinde; kurla TL'ye çevrilir). */
export interface VatInvoice {
  type: ReportInvoice["type"];
  status: string;
  issueDate: Date;
  vatTotal: Numeric;
  withholdingTotal: Numeric;
  exchangeRate: Numeric;
}

export interface VatSummary {
  /** Hesaplanan KDV: satış (tevkif edilen kısım hariç) + alış iadesi */
  outputVat: DecimalValue;
  /** İndirilecek KDV: alış + satış iadesi */
  inputVat: DecimalValue;
  /** 2 No'lu KDV: tevkifatlı alışlarda alıcı olarak sorumlu sıfatıyla beyan edilecek tutar */
  reverseChargeVat: DecimalValue;
  /** Satışlarda alıcı tarafından tevkif edilen (bizim beyan etmediğimiz) KDV */
  withheldBySales: DecimalValue;
  /** Hesaplanan − indirilecek; pozitifse ödenecek, negatifse devreden */
  net: DecimalValue;
}

/**
 * Dönem KDV özeti (ön bilgi). Beyanname yerine geçmez; istisna, özel matrah ve önceki dönem devri dikkate alınmaz.
 */
export function vatSummary(invoices: VatInvoice[], from: Date, to: Date): VatSummary {
  let outputVat = dec(0);
  let inputVat = dec(0);
  let reverseChargeVat = dec(0);
  let withheldBySales = dec(0);
  for (const inv of invoices) {
    if (inv.status === "CANCELLED" || inv.status === "DRAFT") continue;
    if (inv.issueDate < from || inv.issueDate > to) continue;
    const rate = dec(inv.exchangeRate);
    const vat = money(dec(inv.vatTotal).times(rate));
    const withheld = money(dec(inv.withholdingTotal).times(rate));
    switch (inv.type) {
      case "SALES":
        outputVat = outputVat.plus(vat.minus(withheld));
        withheldBySales = withheldBySales.plus(withheld);
        break;
      case "PURCHASE_RETURN":
        outputVat = outputVat.plus(vat);
        break;
      case "PURCHASE":
        inputVat = inputVat.plus(vat);
        reverseChargeVat = reverseChargeVat.plus(withheld);
        break;
      case "SALES_RETURN":
        inputVat = inputVat.plus(vat);
        break;
    }
  }
  return { outputVat, inputVat, reverseChargeVat, withheldBySales, net: outputVat.minus(inputVat) };
}

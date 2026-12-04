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

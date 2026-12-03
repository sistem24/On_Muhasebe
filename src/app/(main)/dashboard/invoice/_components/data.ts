import { addDays, format } from "date-fns";

import type { InvoiceType } from "@/generated/prisma/client";
import { calculateLine, isIssuedByUs } from "@/lib/accounting/invoice-calc";
import { dec, sum } from "@/lib/accounting/money";
import { formatCurrency } from "@/lib/utils";

export type InvoiceCurrency = "TRY" | "USD" | "EUR";

export interface InvoiceProductOption {
  id: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  salePrice: number;
  purchasePrice: number;
  vatRate: number;
  stockQuantity: number;
}

export interface InvoiceLineItem {
  id: string;
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  /** Yüzde */
  discountRate: number;
  /** Yüzde */
  vatRate: number;
  /** Onda bir (0–10) */
  withholdingTenths: number;
}

export interface InvoiceBankOption {
  id: string;
  bankName: string;
  branch: string | null;
  accountNumber: string | null;
  iban: string | null;
  currency: string;
}

export interface InvoiceFromDetails {
  name: string;
  email: string;
  phone: string;
  website: string;
  addressLines: string[];
  taxId: string;
  paymentAccountName: string;
  routingNumber: string;
  issuerName: string;
}

export interface InvoiceToDetails {
  id: string;
  name: string;
  email: string;
  addressLines: string[];
  taxId: string;
  currency: string;
}

export interface InvoiceFormValues {
  invoiceType: InvoiceType;
  currency: InvoiceCurrency;
  /** Fatura dövizi → TRY kuru (TRY faturada 1) */
  exchangeRate: number;
  /** Yalnızca alınan faturalarda (alış, satış iadesi) girilir; kestiğimiz faturalar seriden numaralanır. */
  referenceNumber: string;
  issuedDate: string;
  paymentDueDate: string;
  notes: string;
  from: InvoiceFromDetails;
  to: InvoiceToDetails;
  items: InvoiceLineItem[];
}

export const INVOICE_PAPER_WIDTH = 816;
export const INVOICE_PAPER_HEIGHT = 1056;
export const INVOICE_PAPER_SCALE = 0.6;

export const EMPTY_CLIENT: InvoiceToDetails = {
  id: "",
  name: "",
  email: "",
  addressLines: [],
  taxId: "",
  currency: "TRY",
};

export function isPurchaseSide(type: InvoiceType): boolean {
  return type === "PURCHASE" || type === "PURCHASE_RETURN";
}

export function needsExternalNumber(type: InvoiceType): boolean {
  return !isIssuedByUs(type);
}

export function createLineFromProduct(product: InvoiceProductOption | undefined, type: InvoiceType): InvoiceLineItem {
  return {
    id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: product?.id ?? "",
    description: product?.name ?? "",
    quantity: 1,
    unitPrice: product ? (isPurchaseSide(type) ? product.purchasePrice : product.salePrice) : 0,
    discountRate: 0,
    vatRate: product?.vatRate ?? 20,
    withholdingTenths: 0,
  };
}

export function createDefaultInvoiceValues(params: {
  from: InvoiceFromDetails;
  client?: InvoiceToDetails;
  firstProduct?: InvoiceProductOption;
}): InvoiceFormValues {
  const today = new Date();
  return {
    invoiceType: "SALES",
    currency: "TRY",
    exchangeRate: 1,
    referenceNumber: "",
    issuedDate: format(today, "yyyy-MM-dd"),
    paymentDueDate: format(addDays(today, 30), "yyyy-MM-dd"),
    notes: "",
    from: params.from,
    to: params.client ?? EMPTY_CLIENT,
    items: [createLineFromProduct(params.firstProduct, "SALES")],
  };
}

export function formatInvoiceMoney(value: number, currency: InvoiceCurrency = "TRY") {
  const safe = Number.isFinite(value) ? value : 0;
  return formatCurrency(safe, {
    currency,
    locale: "tr-TR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getCurrencySymbol(currency: InvoiceCurrency): string {
  if (currency === "USD") return "$";
  if (currency === "EUR") return "€";
  return "₺";
}

export interface LineView {
  gross: number;
  discount: number;
  net: number;
  vat: number;
  withheldVat: number;
  lineTotal: number;
  valid: boolean;
}

export interface TotalsView {
  subtotal: number;
  discountTotal: number;
  netTotal: number;
  vatTotal: number;
  withholdingTotal: number;
  grandTotal: number;
  payableTotal: number;
  /** KDV oranına göre matrah/KDV dökümü (faturada ayrı gösterilir) */
  vatBreakdown: { rate: number; net: number; vat: number }[];
}

const ZERO_LINE: LineView = { gross: 0, discount: 0, net: 0, vat: 0, withheldVat: 0, lineTotal: 0, valid: false };

/** Form satırının canlı hesabı: sunucuyla aynı çekirdek (satır bazında yuvarlama). Geçersiz satır sıfır sayılır. */
export function getLineView(item?: InvoiceLineItem): LineView {
  if (!item) return ZERO_LINE;
  try {
    const line = calculateLine({
      quantity: Number.isFinite(item.quantity) ? item.quantity : 0,
      unitPrice: Number.isFinite(item.unitPrice) ? item.unitPrice : 0,
      discountRate: Number.isFinite(item.discountRate) ? item.discountRate : 0,
      vatRate: Number.isFinite(item.vatRate) ? item.vatRate : 0,
      withholdingTenths: item.withholdingTenths ?? 0,
    });
    return {
      gross: line.gross.toNumber(),
      discount: line.discount.toNumber(),
      net: line.net.toNumber(),
      vat: line.vat.toNumber(),
      withheldVat: line.withheldVat.toNumber(),
      lineTotal: line.lineTotal.toNumber(),
      valid: true,
    };
  } catch {
    return ZERO_LINE;
  }
}

export function getTotalsView(invoice: Pick<InvoiceFormValues, "items">): TotalsView {
  const items = invoice.items ?? [];
  const lines = items.map(getLineView);
  const total = (pick: (l: LineView) => number) => sum(lines.map(pick)).toNumber();
  const grandTotal = dec(total((l) => l.net)).plus(total((l) => l.vat));

  const byRate = new Map<number, { net: number; vat: number }>();
  items.forEach((item, i) => {
    const line = lines[i];
    if (!line?.valid) return;
    const prev = byRate.get(item.vatRate) ?? { net: 0, vat: 0 };
    byRate.set(item.vatRate, {
      net: dec(prev.net).plus(line.net).toNumber(),
      vat: dec(prev.vat).plus(line.vat).toNumber(),
    });
  });

  return {
    subtotal: total((l) => l.gross),
    discountTotal: total((l) => l.discount),
    netTotal: total((l) => l.net),
    vatTotal: total((l) => l.vat),
    withholdingTotal: total((l) => l.withheldVat),
    grandTotal: grandTotal.toNumber(),
    payableTotal: grandTotal.minus(total((l) => l.withheldVat)).toNumber(),
    vatBreakdown: [...byRate.entries()].sort(([a], [b]) => b - a).map(([rate, v]) => ({ rate, ...v })),
  };
}

import { addDays, format } from "date-fns";

import type { InvoiceType } from "@/generated/prisma/client";
import { formatCurrency } from "@/lib/utils";

export type InvoiceCurrency = "TRY" | "USD" | "EUR";
export type InvoiceDiscountType = "fixed" | "percent";

export interface InvoiceProductOption {
  id: string;
  code: string;
  name: string;
  kind: string;
  salePrice: number;
  purchasePrice: number;
  vatRate: number;
}

export interface InvoiceLineItem {
  id: string;
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceTaxOption {
  id: string;
  name: string;
  rate: number;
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
}

export interface InvoiceFormValues {
  invoiceType: InvoiceType;
  currency: InvoiceCurrency;
  referenceNumber: string;
  issuedDate: string;
  paymentDueDate: string;
  notes: string;
  from: InvoiceFromDetails;
  to: InvoiceToDetails;
  taxId: string;
  discountType: InvoiceDiscountType;
  discountValue: number;
  items: InvoiceLineItem[];
}

export const INVOICE_PAPER_WIDTH = 816;
export const INVOICE_PAPER_HEIGHT = 1056;
export const INVOICE_PAPER_SCALE = 0.6;

export const invoiceTaxOptions: InvoiceTaxOption[] = [
  { id: "kdv-20", name: "KDV", rate: 20 },
  { id: "kdv-10", name: "KDV", rate: 10 },
  { id: "kdv-1", name: "KDV", rate: 1 },
  { id: "none", name: "KDV Muaf", rate: 0 },
];

export function createDefaultInvoiceValues(params?: {
  referenceNumber?: string;
  from?: Partial<InvoiceFromDetails>;
  client?: InvoiceToDetails;
  firstProduct?: InvoiceProductOption;
}): InvoiceFormValues {
  const today = new Date();
  const firstProduct = params?.firstProduct;

  return {
    invoiceType: "SALES",
    currency: "TRY",
    referenceNumber: params?.referenceNumber ?? `FTR-${today.getFullYear()}-001`,
    issuedDate: format(today, "yyyy-MM-dd"),
    paymentDueDate: format(addDays(today, 14), "yyyy-MM-dd"),
    notes: "Fatura bedeli vade tarihinde ilgili banka hesabına ödenmelidir.",
    from: {
      name: params?.from?.name ?? "Demo KOBİ A.Ş.",
      email: params?.from?.email ?? "info@demokobi.com.tr",
      phone: params?.from?.phone ?? "+90 (216) 555 00 00",
      website: params?.from?.website ?? "onmuhasebe.local",
      addressLines: params?.from?.addressLines ?? ["Organize Sanayi Bölgesi 1. Cadde No:14", "İstanbul, Türkiye"],
      taxId: params?.from?.taxId ?? "Kadıköy V.D. / 1234567890",
      paymentAccountName: params?.from?.paymentAccountName ?? "Merkez TL Banka Hesabı",
      routingNumber: params?.from?.routingNumber ?? "TR00 0000 0000 0000 0000 0000 00",
      issuerName: params?.from?.issuerName ?? "Firma Yetkilisi",
    },
    to: params?.client ?? {
      id: "demo-client",
      name: "Anadolu Makine Ltd.",
      email: "finans@anadolumakine.com",
      addressLines: ["İkitelli OSB Mah. No:42", "Başakşehir, İstanbul"],
      taxId: "İkitelli V.D. / 9876543210",
    },
    taxId: firstProduct ? mapVatRateToTaxId(firstProduct.vatRate) : "kdv-20",
    discountType: "fixed",
    discountValue: 0,
    items: [
      {
        id: "line-1",
        productId: firstProduct?.id ?? "",
        description: firstProduct ? firstProduct.name : "Ürün / Hizmet kalemi",
        quantity: 1,
        unitPrice: firstProduct ? firstProduct.salePrice : 0,
      },
    ],
  };
}

export function mapVatRateToTaxId(vatRate: number): string {
  if (vatRate >= 19) return "kdv-20";
  if (vatRate >= 9) return "kdv-10";
  if (vatRate >= 1) return "kdv-1";
  return "none";
}

export function formatInvoiceMoney(value: number, currency: InvoiceCurrency = "TRY") {
  const safe = Number.isFinite(value) ? value : 0;
  const localeMap: Record<InvoiceCurrency, string> = {
    TRY: "tr-TR",
    USD: "en-US",
    EUR: "de-DE",
  };

  return formatCurrency(safe, {
    currency,
    locale: localeMap[currency],
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getCurrencySymbol(currency: InvoiceCurrency): string {
  if (currency === "USD") return "$";
  if (currency === "EUR") return "€";
  return "₺";
}

export function getLineAmount(item?: InvoiceLineItem) {
  if (!item) return 0;

  const quantity = Number.isFinite(item.quantity) ? item.quantity : 0;
  const unitPrice = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;

  return quantity * unitPrice;
}

export function getInvoiceItems(invoice: InvoiceFormValues) {
  return invoice.items ?? [];
}

export function getInvoiceSubtotal(invoice: InvoiceFormValues) {
  return getInvoiceItems(invoice).reduce((subtotal, item) => subtotal + getLineAmount(item), 0);
}

export function getInvoiceTaxOption(invoice: InvoiceFormValues) {
  return invoiceTaxOptions.find((taxOption) => taxOption.id === invoice.taxId) ?? invoiceTaxOptions[0];
}

export function getInvoiceDiscount(invoice: InvoiceFormValues) {
  const subtotal = getInvoiceSubtotal(invoice);
  const discountValue = Number.isFinite(invoice.discountValue) ? invoice.discountValue : 0;
  const discount = invoice.discountType === "percent" ? subtotal * (discountValue / 100) : discountValue;

  return Math.min(Math.max(discount, 0), subtotal);
}

export function getInvoiceTax(invoice: InvoiceFormValues) {
  const taxRate = getInvoiceTaxOption(invoice).rate;

  return Math.max(getInvoiceSubtotal(invoice) - getInvoiceDiscount(invoice), 0) * (taxRate / 100);
}

export function getInvoiceTotal(invoice: InvoiceFormValues) {
  return Math.max(getInvoiceSubtotal(invoice) - getInvoiceDiscount(invoice), 0) + getInvoiceTax(invoice);
}

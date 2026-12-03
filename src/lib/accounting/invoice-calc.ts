import { type DecimalValue, dec, money, type Numeric, qty, sum } from "./money";

/**
 * KDV tevkifat oranları (onda bir cinsinden). Örn. 5/10 → hesaplanan KDV'nin %50'si alıcı tarafından
 * beyan edilir, satıcıya ödenmez. 0 = tevkifat yok.
 */
export const WITHHOLDING_OPTIONS = [
  { value: 0, label: "Tevkifatsız" },
  { value: 2, label: "2/10" },
  { value: 3, label: "3/10" },
  { value: 4, label: "4/10" },
  { value: 5, label: "5/10" },
  { value: 7, label: "7/10" },
  { value: 9, label: "9/10" },
  { value: 10, label: "10/10" },
] as const;

export const VAT_RATE_OPTIONS = [0, 1, 10, 20] as const;

export interface InvoiceLineInput {
  quantity: Numeric;
  unitPrice: Numeric;
  /** Yüzde, 0–100 */
  discountRate?: Numeric;
  /** Yüzde, 0–100 */
  vatRate: Numeric;
  /** Onda bir, 0–10 (WITHHOLDING_OPTIONS) */
  withholdingTenths?: Numeric;
}

export interface InvoiceLineResult {
  quantity: DecimalValue;
  unitPrice: DecimalValue;
  discountRate: DecimalValue;
  vatRate: DecimalValue;
  withholdingTenths: DecimalValue;
  /** miktar × birim fiyat */
  gross: DecimalValue;
  discount: DecimalValue;
  /** KDV matrahı */
  net: DecimalValue;
  vat: DecimalValue;
  withheldVat: DecimalValue;
  /** net + KDV (tevkifat düşülmeden, belge satır toplamı) */
  lineTotal: DecimalValue;
}

export interface InvoiceTotals {
  /** Brüt toplam (iskonto öncesi) */
  subtotal: DecimalValue;
  discountTotal: DecimalValue;
  /** KDV matrahı toplamı */
  netTotal: DecimalValue;
  vatTotal: DecimalValue;
  withholdingTotal: DecimalValue;
  /** Belge genel toplamı = matrah + KDV */
  grandTotal: DecimalValue;
  /** Cariye yansıyan / tahsil edilecek tutar = genel toplam − tevkif edilen KDV */
  payableTotal: DecimalValue;
}

export class InvoiceCalcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvoiceCalcError";
  }
}

function assertRange(value: DecimalValue, min: number, max: number, label: string) {
  if (value.lt(min) || value.gt(max)) throw new InvoiceCalcError(`${label} ${min}–${max} aralığında olmalıdır.`);
}

/**
 * Tek satır: her ara tutar 2 haneye yuvarlanır (e-Fatura satır bazında yuvarlar), toplamlar yuvarlanmış
 * satırların toplamıdır. Böylece belge toplamı satırların toplamıyla her zaman kuruşu kuruşuna tutar.
 */
export function calculateLine(input: InvoiceLineInput): InvoiceLineResult {
  const quantity = qty(input.quantity);
  const unitPrice = qty(input.unitPrice);
  const discountRate = dec(input.discountRate ?? 0);
  const vatRate = dec(input.vatRate);
  const withholdingTenths = dec(input.withholdingTenths ?? 0);

  if (quantity.lte(0)) throw new InvoiceCalcError("Miktar sıfırdan büyük olmalıdır.");
  if (unitPrice.lt(0)) throw new InvoiceCalcError("Birim fiyat negatif olamaz.");
  assertRange(discountRate, 0, 100, "İskonto oranı");
  assertRange(vatRate, 0, 100, "KDV oranı");
  assertRange(withholdingTenths, 0, 10, "Tevkifat oranı");

  const gross = money(quantity.times(unitPrice));
  const discount = money(gross.times(discountRate).dividedBy(100));
  const net = gross.minus(discount);
  const vat = money(net.times(vatRate).dividedBy(100));
  const withheldVat = money(vat.times(withholdingTenths).dividedBy(10));

  return {
    quantity,
    unitPrice,
    discountRate,
    vatRate,
    withholdingTenths,
    gross,
    discount,
    net,
    vat,
    withheldVat,
    lineTotal: net.plus(vat),
  };
}

export function calculateInvoice(lines: InvoiceLineInput[]): { lines: InvoiceLineResult[]; totals: InvoiceTotals } {
  if (lines.length === 0) throw new InvoiceCalcError("En az bir fatura satırı gereklidir.");
  const results = lines.map(calculateLine);

  const subtotal = sum(results.map((l) => l.gross));
  const discountTotal = sum(results.map((l) => l.discount));
  const netTotal = sum(results.map((l) => l.net));
  const vatTotal = sum(results.map((l) => l.vat));
  const withholdingTotal = sum(results.map((l) => l.withheldVat));
  const grandTotal = netTotal.plus(vatTotal);

  return {
    lines: results,
    totals: {
      subtotal,
      discountTotal,
      netTotal,
      vatTotal,
      withholdingTotal,
      grandTotal,
      payableTotal: grandTotal.minus(withholdingTotal),
    },
  };
}

export type InvoiceKind = "SALES" | "PURCHASE" | "SALES_RETURN" | "PURCHASE_RETURN";

/** Kendi düzenlediğimiz belgeler (satış, alış iadesi) seriden numaralanır; alınan belgelerin numarası karşı tarafa aittir. */
export function isIssuedByUs(kind: InvoiceKind): boolean {
  return kind === "SALES" || kind === "PURCHASE_RETURN";
}

/** Stok yönü: satış ve alış iadesi stoktan düşer. */
export function stockDirection(kind: InvoiceKind): 1 | -1 {
  return kind === "SALES" || kind === "PURCHASE_RETURN" ? -1 : 1;
}

/**
 * Cari bakiye yönü (pozitif bakiye = cari bize borçlu / alacağımız):
 * satış ve alış iadesi alacağı artırır, alış ve satış iadesi azaltır.
 */
export function counterpartyDirection(kind: InvoiceKind): 1 | -1 {
  return kind === "SALES" || kind === "PURCHASE_RETURN" ? 1 : -1;
}

/**
 * Fatura tutarını carinin para birimine çevirir.
 * - Aynı para birimi: olduğu gibi.
 * - Cari TRY, fatura dövizli: tutar × kur (kur zorunlu, > 0).
 * - Diğer çapraz durumlar desteklenmez (cari kartı faturanın döviziyle açılmalı).
 */
export function amountInCounterpartyCurrency(
  amount: Numeric,
  invoiceCurrency: string,
  counterpartyCurrency: string,
  exchangeRate: Numeric,
): DecimalValue {
  if (invoiceCurrency === counterpartyCurrency) return money(amount);
  if (counterpartyCurrency === "TRY") {
    const rate = dec(exchangeRate);
    if (rate.lte(0)) throw new InvoiceCalcError(`${invoiceCurrency} fatura için geçerli bir döviz kuru giriniz.`);
    return money(dec(amount).times(rate));
  }
  throw new InvoiceCalcError(
    `Cari hesap ${counterpartyCurrency} cinsinden; ${invoiceCurrency} fatura bu cariye işlenemez. Faturayı ${counterpartyCurrency} ya da TRY olarak düzenleyin.`,
  );
}

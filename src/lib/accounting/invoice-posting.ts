import {
  InvoiceStatus,
  type InvoiceType,
  type Product,
  type ProductKind,
  StockMovementType,
} from "@/generated/prisma/client";
import type { ScopedTransactionClient } from "@/lib/prisma";

import {
  amountInCounterpartyCurrency,
  calculateInvoice,
  counterpartyDirection,
  type InvoiceKind,
  isIssuedByUs,
  stockDirection,
} from "./invoice-calc";
import { type DecimalValue, dec, money, toDbString } from "./money";

/** İş kuralı ihlali: kullanıcıya olduğu gibi gösterilebilir mesaj taşır. */
export class AccountingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountingError";
  }
}

export function formatInvoiceNumber(series: string, year: number, sequence: number): string {
  return `${series}${year}${String(sequence).padStart(9, "0")}`;
}

/**
 * GİB formatında sıradaki belge numarası (ör. FTR2026000000042). Sayaç satırı transaction içinde
 * artırılır; eşzamanlı iki fatura aynı numarayı alamaz, numara atlanmaz (transaction geri alınırsa sayaç da geri alınır).
 */
export async function nextInvoiceNumber(
  tx: ScopedTransactionClient,
  tenantId: string,
  series: string,
  issueDate: Date,
): Promise<string> {
  const year = issueDate.getFullYear();
  const sequence = await tx.documentSequence.upsert({
    where: { tenantId_series_year: { tenantId, series, year } },
    create: { tenantId, series, year, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  return formatInvoiceNumber(series, year, sequence.lastNumber);
}

export interface PostInvoiceLine {
  productId: string;
  description?: string | null;
  quantity: number | string;
  unitPrice: number | string;
  discountRate?: number | string;
  vatRate: number | string;
  withholdingTenths?: number;
  waybillItemId?: string | null;
}

export interface PostInvoiceInput {
  tenantId: string;
  kind: InvoiceKind;
  counterpartyId: string;
  issueDate: Date;
  dueDate?: Date | null;
  currency: string;
  /** Fatura dövizi → TRY kuru. TRY faturada 1. */
  exchangeRate?: number | string;
  /** Alınan belgelerde (alış, satış iadesi) zorunlu; düzenlediğimiz belgelerde yok sayılır ve seriden üretilir. */
  externalNumber?: string;
  notes?: string | null;
  lines: PostInvoiceLine[];
  quoteId?: string | null;
  waybillId?: string | null;
  /** İrsaliyeden faturalamada stok zaten irsaliyeyle hareket etti. */
  skipStock?: boolean;
}

type StockProduct = Pick<Product, "id" | "name" | "kind" | "stockQuantity">;

const MOVEMENT_TYPE: Record<InvoiceKind, StockMovementType> = {
  SALES: StockMovementType.SALE,
  PURCHASE: StockMovementType.PURCHASE,
  SALES_RETURN: StockMovementType.RETURN_IN,
  PURCHASE_RETURN: StockMovementType.RETURN_OUT,
};

function tracksStock(kind: ProductKind): boolean {
  return kind !== "SERVICE";
}

/**
 * Faturayı tek transaction içinde işler: numara, satır hesapları, stok hareketleri (eksi stok kuralı),
 * cari bakiye (cari dövizinde). Tüm fatura oluşturma yolları (fatura ekranı, teklif, irsaliye) bunu kullanır.
 */
export async function postInvoice(tx: ScopedTransactionClient, input: PostInvoiceInput) {
  const { tenantId, kind } = input;

  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { invoiceSeries: true, allowNegativeStock: true },
  });
  if (!tenant) throw new AccountingError("Firma bulunamadı.");

  const counterparty = await tx.counterparty.findFirst({
    where: { id: input.counterpartyId, tenantId, isActive: true },
  });
  if (!counterparty) throw new AccountingError("Cari kart bulunamadı ya da pasif.");

  const productIds = [...new Set(input.lines.map((l) => l.productId))];
  const products = await tx.product.findMany({
    where: { id: { in: productIds }, tenantId },
    select: { id: true, name: true, kind: true, stockQuantity: true },
  });
  const productMap = new Map<string, StockProduct>(products.map((p) => [p.id, p]));
  for (const id of productIds) {
    if (!productMap.has(id)) throw new AccountingError("Seçili stok/hizmet kartı bulunamadı.");
  }

  const { lines, totals } = calculateInvoice(input.lines);
  const exchangeRate = input.currency === "TRY" ? dec(1) : dec(input.exchangeRate ?? 0);
  const counterpartyAmount = amountInCounterpartyCurrency(
    totals.payableTotal,
    input.currency,
    counterparty.currency,
    exchangeRate,
  );

  // Stok planı ve eksi stok kontrolü numara alınmadan ÖNCE yapılır: reddedilen fatura seri numarası tüketmez.
  // Aynı ürün birden çok satırda olabilir; kontrol ürün bazında toplam miktar üzerinden yapılır.
  const stockMoves: { productId: string; delta: DecimalValue; cost: DecimalValue }[] = [];
  if (!input.skipStock) {
    const direction = stockDirection(kind);
    const perProduct = new Map<string, { quantity: DecimalValue; cost: DecimalValue }>();
    input.lines.forEach((line, i) => {
      const calc = lines[i];
      const product = productMap.get(line.productId);
      if (!calc || !product || !tracksStock(product.kind)) return;
      const prev = perProduct.get(product.id);
      perProduct.set(product.id, { quantity: (prev?.quantity ?? dec(0)).plus(calc.quantity), cost: calc.unitPrice });
    });
    for (const [productId, { quantity, cost }] of perProduct) {
      const product = productMap.get(productId);
      if (!product) continue;
      const delta = quantity.times(direction);
      if (direction < 0 && !tenant.allowNegativeStock && dec(product.stockQuantity).plus(delta).lt(0)) {
        throw new AccountingError(
          `${product.name} için yeterli stok yok (mevcut ${dec(product.stockQuantity).toFixed(2)}, istenen ${quantity.toFixed(2)}). Ayarlardan eksi stoka izin verebilirsiniz.`,
        );
      }
      stockMoves.push({ productId, delta, cost });
    }
  }

  let invoiceNumber: string;
  if (isIssuedByUs(kind)) {
    invoiceNumber = await nextInvoiceNumber(tx, tenantId, tenant.invoiceSeries, input.issueDate);
  } else {
    invoiceNumber = (input.externalNumber ?? "").trim().toUpperCase();
    if (invoiceNumber.length < 2) throw new AccountingError("Alınan faturanın numarasını giriniz.");
    const duplicate = await tx.invoice.findFirst({
      where: { tenantId, counterpartyId: counterparty.id, invoiceNumber },
      select: { id: true },
    });
    if (duplicate) throw new AccountingError(`${invoiceNumber} numaralı fatura bu cari için zaten kayıtlı.`);
  }

  const invoice = await tx.invoice.create({
    data: {
      tenantId,
      invoiceNumber,
      type: kind as InvoiceType,
      counterpartyId: counterparty.id,
      quoteId: input.quoteId ?? null,
      waybillId: input.waybillId ?? null,
      issueDate: input.issueDate,
      dueDate: input.dueDate ?? null,
      currency: input.currency,
      exchangeRate: exchangeRate.toFixed(6),
      subtotal: toDbString(totals.subtotal),
      discountTotal: toDbString(totals.discountTotal),
      vatTotal: toDbString(totals.vatTotal),
      grandTotal: toDbString(totals.grandTotal),
      withholdingTotal: toDbString(totals.withholdingTotal),
      payableTotal: toDbString(totals.payableTotal),
      counterpartyAmount: toDbString(counterpartyAmount),
      status: InvoiceStatus.POSTED,
      notes: input.notes?.trim() || null,
      items: {
        create: input.lines.map((line, i) => {
          const calc = lines[i];
          if (!calc) throw new AccountingError("Fatura satırı hesaplanamadı.");
          return {
            productId: line.productId,
            waybillItemId: line.waybillItemId ?? null,
            description: line.description?.trim() || null,
            quantity: calc.quantity.toFixed(4),
            unitPrice: calc.unitPrice.toFixed(4),
            discountRate: calc.discountRate.toFixed(2),
            vatRate: calc.vatRate.toFixed(2),
            withholdingTenths: calc.withholdingTenths.toNumber(),
            netAmount: toDbString(calc.net),
            vatAmount: toDbString(calc.vat),
            withheldVat: toDbString(calc.withheldVat),
            lineTotal: toDbString(calc.lineTotal),
          };
        }),
      },
    },
  });

  for (const move of stockMoves) {
    await tx.product.update({
      where: { id: move.productId, tenantId },
      data: { stockQuantity: { increment: move.delta.toFixed(4) } },
    });
    await tx.stockMovement.create({
      data: {
        tenantId,
        productId: move.productId,
        type: MOVEMENT_TYPE[kind],
        quantity: move.delta.toFixed(4),
        unitCost: move.cost.toFixed(4),
        referenceType: "INVOICE",
        referenceId: invoice.id,
        notes: `${invoiceNumber} faturası`,
        movementDate: input.issueDate,
      },
    });
  }

  await tx.counterparty.update({
    where: { id: counterparty.id, tenantId },
    data: { balance: { increment: counterpartyAmount.times(counterpartyDirection(kind)).toFixed(2) } },
  });

  return { invoice, totals, counterpartyAmount };
}

/**
 * Faturayı iptal eder ve tüm etkilerini birebir geri alır: stok hareketleri ters kayıtla, cari bakiye
 * faturanın cariye yansıyan tutarı kadar, irsaliye kalemlerinin faturalanan miktarı.
 * Tahsilatı/ödemesi yapılmış ya da e-belgesi gönderilmiş fatura iptal edilemez.
 */
export async function cancelInvoice(tx: ScopedTransactionClient, tenantId: string, invoiceId: string, reason: string) {
  const invoice = await tx.invoice.findFirst({
    where: { id: invoiceId, tenantId },
    include: { items: true, eDocuments: { select: { status: true } } },
  });
  if (!invoice) throw new AccountingError("Fatura bulunamadı.");
  if (invoice.status === InvoiceStatus.CANCELLED) throw new AccountingError("Fatura zaten iptal edilmiş.");
  if (dec(invoice.paidAmount).gt(0)) {
    throw new AccountingError("Tahsilatı/ödemesi işlenmiş fatura iptal edilemez. Önce ilgili hareketi ters kaydedin.");
  }
  if (invoice.eDocuments.some((d) => d.status === "QUEUED" || d.status === "SENT" || d.status === "ACCEPTED")) {
    throw new AccountingError("e-Belgesi GİB'e gönderilmiş fatura buradan iptal edilemez; iade faturası düzenleyin.");
  }

  const movements = await tx.stockMovement.findMany({
    where: { tenantId, referenceType: "INVOICE", referenceId: invoice.id },
  });
  for (const movement of movements) {
    const reverse = dec(movement.quantity).negated();
    await tx.product.update({
      where: { id: movement.productId, tenantId },
      data: { stockQuantity: { increment: reverse.toFixed(4) } },
    });
    await tx.stockMovement.create({
      data: {
        tenantId,
        productId: movement.productId,
        type: movement.type,
        quantity: reverse.toFixed(4),
        unitCost: movement.unitCost,
        referenceType: "INVOICE_CANCEL",
        referenceId: invoice.id,
        notes: `${invoice.invoiceNumber} iptali`,
      },
    });
  }

  for (const item of invoice.items) {
    if (!item.waybillItemId) continue;
    await tx.waybillItem.update({
      where: { id: item.waybillItemId },
      data: { invoicedQty: { decrement: item.quantity } },
    });
  }

  const kind = invoice.type as InvoiceKind;
  await tx.counterparty.update({
    where: { id: invoice.counterpartyId, tenantId },
    data: {
      balance: { decrement: money(invoice.counterpartyAmount).times(counterpartyDirection(kind)).toFixed(2) },
    },
  });

  return tx.invoice.update({
    where: { id: invoice.id, tenantId },
    data: { status: InvoiceStatus.CANCELLED, cancelledAt: new Date(), cancelReason: reason.trim() || null },
  });
}

/** Tahsilat/ödeme sonrası faturanın kalan tutarı ve durum geçişi. Fazla tahsilat ve iptal faturaya ödeme engellenir. */
export function applyPaymentToInvoice(
  invoice: { status: InvoiceStatus; paidAmount: { toString(): string }; payableTotal: { toString(): string } },
  amount: number | string,
): { paidAmount: string; status: InvoiceStatus } {
  if (invoice.status === InvoiceStatus.CANCELLED)
    throw new AccountingError("İptal edilmiş faturaya tahsilat/ödeme işlenemez.");
  if (invoice.status === InvoiceStatus.DRAFT) throw new AccountingError("Taslak faturaya tahsilat/ödeme işlenemez.");
  const remaining = money(invoice.payableTotal).minus(money(invoice.paidAmount));
  const value = money(amount);
  if (value.gt(remaining)) {
    throw new AccountingError(`Tutar, faturanın kalan bakiyesinden (${remaining.toFixed(2)}) büyük olamaz.`);
  }
  const paid = money(invoice.paidAmount).plus(value);
  return {
    paidAmount: paid.toFixed(2),
    status: paid.gte(money(invoice.payableTotal)) ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL_PAID,
  };
}

/** Ters kaydedilen tahsilat/ödemenin faturadaki etkisini geri alır (ödenen tutar ve durum). */
export function revertPaymentOnInvoice(
  invoice: { status: InvoiceStatus; paidAmount: { toString(): string } },
  amount: number | string,
): { paidAmount: string; status: InvoiceStatus } {
  const paid = money(invoice.paidAmount).minus(money(amount));
  const safePaid = paid.lt(0) ? money(0) : paid;
  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { paidAmount: safePaid.toFixed(2), status: InvoiceStatus.CANCELLED };
  }
  return {
    paidAmount: safePaid.toFixed(2),
    status: safePaid.gt(0) ? InvoiceStatus.PARTIAL_PAID : InvoiceStatus.POSTED,
  };
}

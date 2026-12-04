"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  OrderStatus,
  QuoteStatus,
  StockMovementType,
  type TradeDirection,
  WaybillStatus,
} from "@/generated/prisma/client";
import { InvoiceCalcError } from "@/lib/accounting/invoice-calc";
import { AccountingError, type PostInvoiceLine, postInvoice } from "@/lib/accounting/invoice-posting";
import { dec } from "@/lib/accounting/money";
import { assertTenantRefs } from "@/lib/accounting/refs";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const quoteSchema = z.object({
  quoteNumber: z.string().min(2, "Teklif numarası zorunludur."),
  counterpartyId: z.string().min(1, "Cari seçimi zorunludur."),
  issueDate: z.string().min(1),
  validUntil: z.string().min(1),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
        unitPrice: z.coerce.number().min(0),
        discountRate: z.coerce.number().min(0).max(100),
        vatRate: z.coerce.number().min(0).max(100),
      }),
    )
    .min(1),
});

const orderSchema = z.object({
  orderNumber: z.string().min(2, "Sipariş numarası zorunludur."),
  direction: z.enum(["SALES", "PURCHASE"]),
  counterpartyId: z.string().min(1),
  orderDate: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
  vatRate: z.coerce.number().min(0).max(100),
  notes: z.string().optional(),
});

const waybillSchema = z.object({
  waybillNumber: z.string().min(2, "İrsaliye numarası zorunludur."),
  direction: z.enum(["SALES", "PURCHASE"]),
  counterpartyId: z.string().min(1),
  orderId: z.string().optional(),
  issueDate: z.string().min(1),
  productId: z.string().min(1),
  shippedQty: z.coerce.number().positive("Miktar sıfırdan büyük olmalıdır."),
  unitPrice: z.coerce.number().min(0),
  vatRate: z.coerce.number().min(0).max(100),
  notes: z.string().optional(),
});

const partialInvoiceSchema = z.object({
  waybillId: z.string().min(1),
  /** Alış irsaliyesinde tedarikçinin fatura numarası; satışta seriden otomatik verilir. */
  invoiceNumber: z.string().max(40).optional(),
  lines: z
    .array(
      z.object({
        waybillItemId: z.string().min(1),
        invoiceQty: z.coerce.number().min(0),
      }),
    )
    .min(1),
});

export async function createQuoteAction(input: z.infer<typeof quoteSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz teklif verisi." };
  }

  const data = parsed.data;
  try {
    await assertTenantRefs(ctx.tenant.id, {
      counterpartyId: data.counterpartyId,
      productIds: data.items.map((i) => i.productId),
    });
  } catch (err) {
    return { ok: false as const, error: accountingMessage(err, "Kayıt doğrulanamadı.") };
  }
  let subtotal = 0;
  let vatTotal = 0;
  let totalCost = 0;

  const prepared = data.items.map((item) => {
    const gross = item.quantity * item.unitPrice;
    const net = gross * (1 - item.discountRate / 100);
    const vat = net * (item.vatRate / 100);
    const lineTotal = net + vat;
    subtotal += net;
    vatTotal += vat;
    totalCost += item.quantity * item.unitCost;
    return { ...item, lineTotal };
  });

  const totalAmount = subtotal + vatTotal;
  const profitMarginPct = subtotal > 0 ? ((subtotal - totalCost) / subtotal) * 100 : 0;

  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.quote.create({
        data: {
          tenantId: ctx.tenant.id,
          quoteNumber: data.quoteNumber.trim().toUpperCase(),
          counterpartyId: data.counterpartyId,
          issueDate: new Date(data.issueDate),
          validUntil: new Date(data.validUntil),
          status: QuoteStatus.SENT,
          subtotal,
          vatTotal,
          totalAmount,
          totalCost,
          profitMarginPct,
          notes: data.notes?.trim() || null,
          items: {
            create: prepared.map((p) => ({
              productId: p.productId,
              quantity: p.quantity,
              unitCost: p.unitCost,
              unitPrice: p.unitPrice,
              discountRate: p.discountRate,
              vatRate: p.vatRate,
              lineTotal: p.lineTotal,
            })),
          },
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "quotes",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Satış teklifi oluşturuldu: ${created.quoteNumber} (Kâr %${profitMarginPct.toFixed(1)})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Teklif kaydedilemedi." };
  }

  revalidatePath("/dashboard/logistics");
  return { ok: true as const };
}

export async function updateQuoteDecisionAction(quoteId: string, decision: "APPROVED" | "REJECTED", reason?: string) {
  const ctx = await requireTenantContext("invoice:manage");

  const quote = await prisma.quote.findFirst({ where: { id: quoteId, tenantId: ctx.tenant.id } });
  if (!quote) return { ok: false as const, error: "Teklif bulunamadı." };
  if (decision === "REJECTED" && !reason?.trim()) {
    return { ok: false as const, error: "Ret nedeni belirtmelisiniz." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.quote.update({
      where: { id: quote.id, tenantId: ctx.tenant.id },
      data: {
        status: decision === "APPROVED" ? QuoteStatus.APPROVED : QuoteStatus.REJECTED,
        rejectionReason: decision === "REJECTED" ? reason?.trim() : null,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "quotes",
      action: AuditAction.UPDATE,
      recordId: quote.id,
      summary: `${quote.quoteNumber} teklifi ${decision === "APPROVED" ? "onaylandı" : "reddedildi"}`,
    });
  });

  revalidatePath("/dashboard/logistics");
  return { ok: true as const };
}

export async function convertQuoteToInvoiceAction(quoteId: string) {
  const ctx = await requireTenantContext("invoice:manage");

  try {
    await prisma.$transaction(async (tx) => {
      const quote = await tx.quote.findFirst({
        where: { id: quoteId, tenantId: ctx.tenant.id },
        include: { items: true },
      });
      if (!quote) throw new AccountingError("Teklif bulunamadı.");
      if (quote.status === QuoteStatus.CONVERTED) throw new AccountingError("Bu teklif zaten faturaya dönüştürülmüş.");

      const { invoice } = await postInvoice(tx, {
        tenantId: ctx.tenant.id,
        kind: "SALES",
        counterpartyId: quote.counterpartyId,
        quoteId: quote.id,
        issueDate: new Date(),
        currency: quote.currency,
        exchangeRate: 1,
        notes: `${quote.quoteNumber} teklifinden dönüştürüldü`,
        lines: quote.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity.toString(),
          unitPrice: item.unitPrice.toString(),
          discountRate: item.discountRate.toString(),
          vatRate: item.vatRate.toString(),
        })),
      });

      await tx.quote.update({
        where: { id: quote.id, tenantId: ctx.tenant.id },
        data: { status: QuoteStatus.CONVERTED },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "quotes",
        action: AuditAction.CREATE,
        recordId: invoice.id,
        summary: `${quote.quoteNumber} teklifi faturaya dönüştürüldü: ${invoice.invoiceNumber}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: accountingMessage(err, "Faturaya dönüştürülemedi.") };
  }

  revalidatePath("/dashboard/logistics");
  revalidatePath("/dashboard/invoice");
  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

export async function createOrderAction(input: z.infer<typeof orderSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz sipariş verisi." };
  }

  const d = parsed.data;
  try {
    await assertTenantRefs(ctx.tenant.id, { counterpartyId: d.counterpartyId, productIds: [d.productId] });
  } catch (err) {
    return { ok: false as const, error: accountingMessage(err, "Kayıt doğrulanamadı.") };
  }
  const totalAmount = d.quantity * d.unitPrice * (1 + d.vatRate / 100);

  await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        tenantId: ctx.tenant.id,
        orderNumber: d.orderNumber.trim().toUpperCase(),
        direction: d.direction as TradeDirection,
        counterpartyId: d.counterpartyId,
        orderDate: new Date(d.orderDate),
        status: OrderStatus.OPEN,
        totalAmount,
        notes: d.notes?.trim() || null,
        items: {
          create: [
            {
              productId: d.productId,
              quantity: d.quantity,
              unitPrice: d.unitPrice,
              vatRate: d.vatRate,
            },
          ],
        },
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "orders",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Sipariş oluşturuldu: ${created.orderNumber}`,
    });
  });

  revalidatePath("/dashboard/logistics");
  return { ok: true as const };
}

export async function createWaybillAction(input: z.infer<typeof waybillSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = waybillSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz irsaliye verisi." };
  }

  const d = parsed.data;
  try {
    await assertTenantRefs(ctx.tenant.id, { counterpartyId: d.counterpartyId, productIds: [d.productId] });
  } catch (err) {
    return { ok: false as const, error: accountingMessage(err, "Kayıt doğrulanamadı.") };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({ where: { id: d.productId, tenantId: ctx.tenant.id } });
      if (!product) throw new Error("Stok kartı bulunamadı.");

      const created = await tx.waybill.create({
        data: {
          tenantId: ctx.tenant.id,
          waybillNumber: d.waybillNumber.trim().toUpperCase(),
          direction: d.direction as TradeDirection,
          counterpartyId: d.counterpartyId,
          orderId: d.orderId || null,
          issueDate: new Date(d.issueDate),
          status: WaybillStatus.PENDING,
          notes: d.notes?.trim() || null,
          items: {
            create: [
              {
                productId: d.productId,
                shippedQty: d.shippedQty,
                invoicedQty: 0,
                unitPrice: d.unitPrice,
                vatRate: d.vatRate,
              },
            ],
          },
        },
      });

      if (product.kind !== "SERVICE") {
        const stockDelta = d.direction === "SALES" ? -d.shippedQty : d.shippedQty;
        await tx.product.update({
          where: { id: product.id, tenantId: ctx.tenant.id },
          data: { stockQuantity: { increment: stockDelta } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: ctx.tenant.id,
            productId: product.id,
            type: d.direction === "SALES" ? StockMovementType.SALE : StockMovementType.PURCHASE,
            quantity: stockDelta,
            unitCost: d.unitPrice,
            referenceType: "WAYBILL",
            referenceId: created.id,
            notes: `${created.waybillNumber} irsaliyesi`,
          },
        });
      }

      if (d.orderId) {
        await tx.order.update({
          where: { id: d.orderId, tenantId: ctx.tenant.id },
          data: { status: OrderStatus.COMPLETED },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "waybills",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `İrsaliye oluşturuldu: ${created.waybillNumber}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "İrsaliye oluşturulamadı." };
  }

  revalidatePath("/dashboard/logistics");
  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

export async function invoiceWaybillPartialAction(input: z.infer<typeof partialInvoiceSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = partialInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz kısmi faturalandırma verisi." };
  }

  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const waybill = await tx.waybill.findFirst({
        where: { id: data.waybillId, tenantId: ctx.tenant.id },
        include: { items: true },
      });
      if (!waybill) throw new AccountingError("İrsaliye bulunamadı.");

      const itemMap = new Map(waybill.items.map((i) => [i.id, i]));
      const lines: PostInvoiceLine[] = [];

      for (const reqLine of data.lines) {
        if (reqLine.invoiceQty <= 0) continue;
        const wbItem = itemMap.get(reqLine.waybillItemId);
        if (!wbItem) throw new AccountingError("İrsaliye kalemi bulunamadı.");

        const remaining = dec(wbItem.shippedQty).minus(dec(wbItem.invoicedQty));
        if (dec(reqLine.invoiceQty).gt(remaining)) {
          throw new AccountingError(
            `Faturalandırılacak miktar bekleyen miktardan (${remaining.toFixed(2)}) büyük olamaz.`,
          );
        }

        lines.push({
          productId: wbItem.productId,
          waybillItemId: wbItem.id,
          quantity: reqLine.invoiceQty,
          unitPrice: wbItem.unitPrice.toString(),
          discountRate: wbItem.discountRate.toString(),
          vatRate: wbItem.vatRate.toString(),
        });

        await tx.waybillItem.update({
          where: { id: wbItem.id },
          data: { invoicedQty: { increment: reqLine.invoiceQty } },
        });
      }

      if (lines.length === 0) {
        throw new AccountingError("Faturalandırılacak miktar sıfırdan büyük olmalıdır.");
      }

      // Stok irsaliyeyle zaten hareket etti; fatura yalnızca cari ve belge etkisi yaratır.
      const { invoice } = await postInvoice(tx, {
        tenantId: ctx.tenant.id,
        kind: waybill.direction === "SALES" ? "SALES" : "PURCHASE",
        counterpartyId: waybill.counterpartyId,
        waybillId: waybill.id,
        issueDate: new Date(),
        currency: "TRY",
        externalNumber: data.invoiceNumber,
        notes: `${waybill.waybillNumber} irsaliyesinden faturalandırma`,
        lines,
        skipStock: true,
      });

      const updatedItems = await tx.waybillItem.findMany({ where: { waybillId: waybill.id } });
      const allInvoiced = updatedItems.every((it) => dec(it.invoicedQty).gte(dec(it.shippedQty)));
      const anyInvoiced = updatedItems.some((it) => dec(it.invoicedQty).gt(0));
      let nextStatus: WaybillStatus = WaybillStatus.PENDING;
      if (allInvoiced) nextStatus = WaybillStatus.INVOICED;
      else if (anyInvoiced) nextStatus = WaybillStatus.PARTIAL_INVOICED;

      await tx.waybill.update({
        where: { id: waybill.id, tenantId: ctx.tenant.id },
        data: { status: nextStatus },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "waybills",
        action: AuditAction.CREATE,
        recordId: invoice.id,
        summary: `${waybill.waybillNumber} irsaliyesinden fatura kesildi: ${invoice.invoiceNumber}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: accountingMessage(err, "Faturalandırma başarısız.") };
  }

  revalidatePath("/dashboard/logistics");
  revalidatePath("/dashboard/invoice");
  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

function accountingMessage(err: unknown, fallback: string): string {
  if (err instanceof AccountingError || err instanceof InvoiceCalcError) return err.message;
  console.error(fallback, err);
  return fallback;
}

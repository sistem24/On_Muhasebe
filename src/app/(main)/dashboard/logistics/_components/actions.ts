"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  InvoiceStatus,
  InvoiceType,
  OrderStatus,
  QuoteStatus,
  StockMovementType,
  type TradeDirection,
  WaybillStatus,
} from "@/generated/prisma/client";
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
  invoiceNumber: z.string().min(2, "Fatura numarası zorunludur."),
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
        include: { items: { include: { product: true } } },
      });
      if (!quote) throw new Error("Teklif bulunamadı.");
      if (quote.status === QuoteStatus.CONVERTED) throw new Error("Bu teklif zaten faturaya dönüştürülmüş.");

      const invoiceNumber = `FTR-${quote.quoteNumber}`;
      const invoice = await tx.invoice.create({
        data: {
          tenantId: ctx.tenant.id,
          invoiceNumber,
          type: InvoiceType.SALES,
          counterpartyId: quote.counterpartyId,
          quoteId: quote.id,
          issueDate: new Date(),
          currency: quote.currency,
          subtotal: quote.subtotal,
          discountTotal: 0,
          vatTotal: quote.vatTotal,
          grandTotal: quote.totalAmount,
          status: InvoiceStatus.POSTED,
          notes: `${quote.quoteNumber} teklifinden dönüştürüldü`,
          items: {
            create: quote.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discountRate: item.discountRate,
              vatRate: item.vatRate,
              lineTotal: item.lineTotal,
            })),
          },
        },
      });

      for (const item of quote.items) {
        if (item.product.kind === "SERVICE") continue;
        const qty = Number(item.quantity);
        await tx.product.update({
          where: { id: item.productId, tenantId: ctx.tenant.id },
          data: { stockQuantity: { decrement: qty } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: ctx.tenant.id,
            productId: item.productId,
            type: StockMovementType.SALE,
            quantity: -qty,
            unitCost: item.unitPrice,
            referenceType: "INVOICE",
            referenceId: invoice.id,
            notes: `${invoiceNumber} (Tekliften)`,
          },
        });
      }

      await tx.counterparty.update({
        where: { id: quote.counterpartyId, tenantId: ctx.tenant.id },
        data: { balance: { increment: Number(quote.totalAmount) } },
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
        summary: `${quote.quoteNumber} teklifi faturaya dönüştürüldü: ${invoiceNumber}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Faturaya dönüştürülemedi." };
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
      if (!waybill) throw new Error("İrsaliye bulunamadı.");

      const itemMap = new Map(waybill.items.map((i) => [i.id, i]));
      let subtotal = 0;
      let vatTotal = 0;
      const invoiceItemsData: Array<{
        productId: string;
        waybillItemId: string;
        quantity: number;
        unitPrice: number;
        discountRate: number;
        vatRate: number;
        lineTotal: number;
      }> = [];

      for (const reqLine of data.lines) {
        if (reqLine.invoiceQty <= 0) continue;
        const wbItem = itemMap.get(reqLine.waybillItemId);
        if (!wbItem) throw new Error("İrsaliye kalemi bulunamadı.");

        const remaining = Number(wbItem.shippedQty) - Number(wbItem.invoicedQty);
        if (reqLine.invoiceQty > remaining) {
          throw new Error(`Faturalandırılacak miktar bekleyen miktardan (${remaining}) büyük olamaz.`);
        }

        const unitPrice = Number(wbItem.unitPrice);
        const vatRate = Number(wbItem.vatRate);
        const discountRate = Number(wbItem.discountRate);
        const net = reqLine.invoiceQty * unitPrice * (1 - discountRate / 100);
        const vat = net * (vatRate / 100);
        const lineTotal = net + vat;

        subtotal += net;
        vatTotal += vat;

        invoiceItemsData.push({
          productId: wbItem.productId,
          waybillItemId: wbItem.id,
          quantity: reqLine.invoiceQty,
          unitPrice,
          discountRate,
          vatRate,
          lineTotal,
        });

        await tx.waybillItem.update({
          where: { id: wbItem.id },
          data: { invoicedQty: { increment: reqLine.invoiceQty } },
        });
      }

      if (invoiceItemsData.length === 0) {
        throw new Error("Faturalandırılacak miktar sıfırdan büyük olmalıdır.");
      }

      const grandTotal = subtotal + vatTotal;
      const invoiceType = waybill.direction === "SALES" ? InvoiceType.SALES : InvoiceType.PURCHASE;

      const invoice = await tx.invoice.create({
        data: {
          tenantId: ctx.tenant.id,
          invoiceNumber: data.invoiceNumber.trim().toUpperCase(),
          type: invoiceType,
          counterpartyId: waybill.counterpartyId,
          waybillId: waybill.id,
          issueDate: new Date(),
          currency: "TRY",
          subtotal,
          discountTotal: 0,
          vatTotal,
          grandTotal,
          status: InvoiceStatus.POSTED,
          notes: `${waybill.waybillNumber} irsaliyesinden kısmi/tam faturalandırma`,
          items: { create: invoiceItemsData },
        },
      });

      const balanceDelta = waybill.direction === "SALES" ? grandTotal : -grandTotal;
      await tx.counterparty.update({
        where: { id: waybill.counterpartyId, tenantId: ctx.tenant.id },
        data: { balance: { increment: balanceDelta } },
      });

      const updatedItems = await tx.waybillItem.findMany({ where: { waybillId: waybill.id } });
      const allInvoiced = updatedItems.every((it) => Number(it.invoicedQty) >= Number(it.shippedQty));
      const anyInvoiced = updatedItems.some((it) => Number(it.invoicedQty) > 0);
      const nextStatus = allInvoiced
        ? WaybillStatus.INVOICED
        : anyInvoiced
          ? WaybillStatus.PARTIAL_INVOICED
          : WaybillStatus.PENDING;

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
    return { ok: false as const, error: err instanceof Error ? err.message : "Kısmi faturalandırma başarısız." };
  }

  revalidatePath("/dashboard/logistics");
  revalidatePath("/dashboard/invoice");
  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

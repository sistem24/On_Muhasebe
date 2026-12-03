"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  InvoiceStatus,
  type InvoiceType,
  type Prisma,
  StockMovementType,
} from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const invoiceLineSchema = z.object({
  productId: z.string().min(1, "Ürün/Hizmet seçiniz."),
  description: z.string().optional(),
  quantity: z.coerce.number().positive("Miktar sıfırdan büyük olmalıdır."),
  unitPrice: z.coerce.number().min(0),
  discountRate: z.coerce.number().min(0).max(100),
  vatRate: z.coerce.number().min(0).max(100),
});

const invoiceSchema = z.object({
  invoiceNumber: z.string().min(2, "Fatura numarası zorunludur."),
  type: z.enum(["SALES", "PURCHASE", "SALES_RETURN", "PURCHASE_RETURN"]),
  counterpartyId: z.string().min(1, "Cari seçimi zorunludur."),
  issueDate: z.string().min(1),
  dueDate: z.string().optional(),
  currency: z.enum(["TRY", "USD", "EUR"]),
  notes: z.string().optional(),
  draftId: z.string().optional(),
  items: z.array(invoiceLineSchema).min(1, "En az bir fatura satırı eklemelisiniz."),
});

const draftSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  type: z.enum(["SALES", "PURCHASE", "SALES_RETURN", "PURCHASE_RETURN"]),
  payload: z.record(z.string(), z.unknown()),
});

export async function createInvoiceAction(input: z.infer<typeof invoiceSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz fatura verisi." };
  }

  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const counterparty = await tx.counterparty.findFirst({
        where: { id: data.counterpartyId, tenantId: ctx.tenant.id },
      });
      if (!counterparty) throw new Error("Cari kart bulunamadı.");

      const productIds = [...new Set(data.items.map((i) => i.productId))];
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, tenantId: ctx.tenant.id },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotal = 0;
      let discountTotal = 0;
      let vatTotal = 0;

      const computedItems = data.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) throw new Error("Seçili stok/hizmet kartı bulunamadı.");

        const gross = item.quantity * item.unitPrice;
        const discount = gross * (item.discountRate / 100);
        const net = gross - discount;
        const vat = net * (item.vatRate / 100);
        const lineTotal = net + vat;

        subtotal += gross;
        discountTotal += discount;
        vatTotal += vat;

        return { item, product, lineTotal };
      });

      const grandTotal = subtotal - discountTotal + vatTotal;

      const invoice = await tx.invoice.create({
        data: {
          tenantId: ctx.tenant.id,
          invoiceNumber: data.invoiceNumber.trim().toUpperCase(),
          type: data.type as InvoiceType,
          counterpartyId: counterparty.id,
          issueDate: new Date(data.issueDate),
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          currency: data.currency,
          subtotal,
          discountTotal,
          vatTotal,
          grandTotal,
          status: InvoiceStatus.POSTED,
          notes: data.notes?.trim() || null,
          items: {
            create: computedItems.map(({ item, lineTotal }) => ({
              productId: item.productId,
              description: item.description?.trim() || null,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discountRate: item.discountRate,
              vatRate: item.vatRate,
              lineTotal,
            })),
          },
        },
      });

      const isStockOut = data.type === "SALES" || data.type === "PURCHASE_RETURN";
      const movementTypeMap: Record<InvoiceType, StockMovementType> = {
        SALES: StockMovementType.SALE,
        PURCHASE: StockMovementType.PURCHASE,
        SALES_RETURN: StockMovementType.RETURN_IN,
        PURCHASE_RETURN: StockMovementType.RETURN_OUT,
      };

      for (const { item, product } of computedItems) {
        if (product.kind === "SERVICE") continue;
        const delta = isStockOut ? -item.quantity : item.quantity;
        await tx.product.update({
          where: { id: product.id, tenantId: ctx.tenant.id },
          data: { stockQuantity: { increment: delta } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: ctx.tenant.id,
            productId: product.id,
            type: movementTypeMap[data.type as InvoiceType],
            quantity: delta,
            unitCost: item.unitPrice,
            referenceType: "INVOICE",
            referenceId: invoice.id,
            notes: `${invoice.invoiceNumber} faturası`,
            movementDate: new Date(data.issueDate),
          },
        });
      }

      const counterpartyDelta = data.type === "SALES" || data.type === "PURCHASE_RETURN" ? grandTotal : -grandTotal;
      await tx.counterparty.update({
        where: { id: counterparty.id, tenantId: ctx.tenant.id },
        data: { balance: { increment: counterpartyDelta } },
      });

      if (data.draftId) {
        await tx.invoiceDraft.deleteMany({
          where: { id: data.draftId, tenantId: ctx.tenant.id, userId: ctx.user.id },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "invoice",
        action: AuditAction.CREATE,
        recordId: invoice.id,
        summary: `Fatura kesildi: ${invoice.invoiceNumber} (${grandTotal.toFixed(2)} ${data.currency})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Fatura oluşturulamadı." };
  }

  revalidatePath("/dashboard/invoice");
  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

export async function saveInvoiceDraftAction(input: z.infer<typeof draftSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Taslak kaydedilemedi." };
  }

  const payload = parsed.data.payload as Prisma.InputJsonValue;

  if (parsed.data.id) {
    const updated = await prisma.invoiceDraft.updateMany({
      where: { id: parsed.data.id, tenantId: ctx.tenant.id, userId: ctx.user.id },
      data: {
        title: parsed.data.title,
        type: parsed.data.type as InvoiceType,
        payload,
      },
    });
    if (updated.count > 0) {
      revalidatePath("/dashboard/invoice");
      return { ok: true as const, draftId: parsed.data.id };
    }
  }

  const created = await prisma.invoiceDraft.create({
    data: {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      title: parsed.data.title,
      type: parsed.data.type as InvoiceType,
      payload,
    },
  });

  revalidatePath("/dashboard/invoice");
  return { ok: true as const, draftId: created.id };
}

export async function deleteInvoiceDraftAction(draftId: string) {
  const ctx = await requireTenantContext("invoice:manage");
  await prisma.invoiceDraft.deleteMany({
    where: { id: draftId, tenantId: ctx.tenant.id, userId: ctx.user.id },
  });
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

const quickCounterpartySchema = z.object({
  name: z.string().min(2, "Cari adı en az 2 karakter olmalıdır."),
  email: z.string().email("Geçerli bir e-posta giriniz.").optional().or(z.literal("")),
  taxNumber: z.string().optional(),
  address: z.string().optional(),
});

export async function quickCreateCounterpartyAction(input: z.infer<typeof quickCounterpartySchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = quickCounterpartySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz cari bilgisi." };
  }

  try {
    const code = `CR-${Date.now().toString().slice(-6)}`;
    const created = await prisma.$transaction(async (tx) => {
      const card = await tx.counterparty.create({
        data: {
          tenantId: ctx.tenant.id,
          code,
          name: parsed.data.name.trim(),
          type: "CUSTOMER",
          email: parsed.data.email?.trim() || null,
          taxNumber: parsed.data.taxNumber?.trim() || null,
          address: parsed.data.address?.trim() || null,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "counterparty",
        action: AuditAction.CREATE,
        recordId: card.id,
        summary: `Fatura ekranından yeni cari eklendi: ${card.name}`,
      });
      return card;
    });

    revalidatePath("/dashboard/invoice");
    revalidatePath("/dashboard/crm");
    return {
      ok: true as const,
      counterparty: {
        id: created.id,
        name: created.name,
        email: created.email ?? "",
        addressLines: created.address ? created.address.split(/\r?\n/) : [],
        taxId: created.taxNumber ?? "",
      },
    };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Cari kart oluşturulamadı." };
  }
}

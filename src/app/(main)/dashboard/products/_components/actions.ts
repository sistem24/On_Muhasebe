"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction, type ProductKind, StockMovementType } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const productSchema = z.object({
  code: z.string().min(2, "Stok/Hizmet kodu en az 2 karakter olmalıdır."),
  name: z.string().min(2, "Ürün/Hizmet adı en az 2 karakter olmalıdır."),
  kind: z.enum(["COMMERCIAL_GOOD", "RAW_MATERIAL", "FINISHED_GOOD", "SERVICE"]),
  unit: z.string().min(1, "Birim zorunludur."),
  purchasePrice: z.coerce.number().min(0),
  salePrice: z.coerce.number().min(0),
  vatRate: z.coerce.number().min(0).max(100),
  currency: z.enum(["TRY", "USD", "EUR"]),
  openingStock: z.coerce.number().min(0),
  criticalLevel: z.coerce.number().min(0),
});

const updatePriceSchema = z.object({
  productId: z.string().min(1),
  purchasePrice: z.coerce.number().min(0),
  salePrice: z.coerce.number().min(0),
});

const countAdjustSchema = z.object({
  productId: z.string().min(1),
  countedQty: z.coerce.number().min(0, "Sayım miktarı negatif olamaz."),
  notes: z.string().optional(),
});

export async function createProductAction(input: z.infer<typeof productSchema>) {
  const ctx = await requireTenantContext("product:manage");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz stok verisi." };
  }

  const data = parsed.data;
  const initialStock = data.kind === "SERVICE" ? 0 : data.openingStock;

  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          tenantId: ctx.tenant.id,
          code: data.code.trim().toUpperCase(),
          name: data.name.trim(),
          kind: data.kind as ProductKind,
          unit: data.unit.trim(),
          purchasePrice: data.purchasePrice,
          salePrice: data.salePrice,
          vatRate: data.vatRate,
          currency: data.currency,
          stockQuantity: initialStock,
          criticalLevel: data.kind === "SERVICE" ? 0 : data.criticalLevel,
        },
      });

      if (initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            tenantId: ctx.tenant.id,
            productId: created.id,
            type: StockMovementType.OPENING,
            quantity: initialStock,
            unitCost: data.purchasePrice,
            notes: "Açılış stoğu",
          },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "products",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Yeni ${data.kind === "SERVICE" ? "hizmet" : "stok"} kartı: ${created.code} - ${created.name}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Kart oluşturulamadı." };
  }

  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

export async function updateProductPriceAction(input: z.infer<typeof updatePriceSchema>) {
  const ctx = await requireTenantContext("product:manage");
  const parsed = updatePriceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Geçersiz fiyat verisi." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.product.findFirst({
        where: { id: parsed.data.productId, tenantId: ctx.tenant.id },
      });
      if (!existing) throw new Error("Stok/Hizmet kartı bulunamadı.");

      await tx.productPriceHistory.create({
        data: {
          tenantId: ctx.tenant.id,
          productId: existing.id,
          oldPurchasePrice: existing.purchasePrice,
          newPurchasePrice: parsed.data.purchasePrice,
          oldSalePrice: existing.salePrice,
          newSalePrice: parsed.data.salePrice,
          changedById: ctx.user.id,
        },
      });

      await tx.product.update({
        where: { id: existing.id, tenantId: ctx.tenant.id },
        data: {
          purchasePrice: parsed.data.purchasePrice,
          salePrice: parsed.data.salePrice,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "products",
        action: AuditAction.UPDATE,
        recordId: existing.id,
        summary: `${existing.code} fiyat güncellendi (Satış: ${Number(existing.salePrice)} → ${parsed.data.salePrice})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Fiyat güncellenemedi." };
  }

  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

export async function recordStockCountAction(input: z.infer<typeof countAdjustSchema>) {
  const ctx = await requireTenantContext("product:manage");
  const parsed = countAdjustSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz sayım verisi." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: parsed.data.productId, tenantId: ctx.tenant.id },
      });
      if (!product) throw new Error("Stok kartı bulunamadı.");
      if (product.kind === "SERVICE") throw new Error("Hizmet kartları için stok sayımı yapılmaz.");

      const current = Number(product.stockQuantity);
      const diff = parsed.data.countedQty - current;

      await tx.product.update({
        where: { id: product.id, tenantId: ctx.tenant.id },
        data: { stockQuantity: parsed.data.countedQty },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: ctx.tenant.id,
          productId: product.id,
          type: StockMovementType.COUNT_ADJUSTMENT,
          quantity: diff,
          unitCost: product.purchasePrice,
          notes: parsed.data.notes?.trim() || `Stok sayımı (${current} → ${parsed.data.countedQty})`,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "products",
        action: AuditAction.UPDATE,
        recordId: product.id,
        summary: `${product.code} stok sayım düzeltmesi: ${current} → ${parsed.data.countedQty}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Sayım kaydedilemedi." };
  }

  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

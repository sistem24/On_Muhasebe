"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction, type ProductKind, StockMovementType } from "@/generated/prisma/client";
import { isUniqueViolation } from "@/lib/accounting/codes";
import { AccountingError } from "@/lib/accounting/invoice-posting";
import { qty } from "@/lib/accounting/money";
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
  vatRate: z.coerce.number().refine((v) => [0, 1, 10, 20].includes(v), "KDV oranı 0, 1, 10 ya da 20 olmalıdır."),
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
    if (isUniqueViolation(err)) return { ok: false as const, error: "Bu stok/hizmet kodu zaten kullanılıyor." };
    console.error("Stok kartı oluşturma hatası", err);
    return { ok: false as const, error: "Kart oluşturulamadı." };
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
      if (!product) throw new AccountingError("Stok kartı bulunamadı.");
      if (product.kind === "SERVICE") throw new AccountingError("Hizmet kartları için stok sayımı yapılmaz.");

      const current = qty(product.stockQuantity);
      const counted = qty(parsed.data.countedQty);
      const diff = counted.minus(current);
      if (diff.isZero()) throw new AccountingError("Sayılan miktar mevcut stokla aynı; düzeltme gerekmiyor.");

      await tx.product.update({
        where: { id: product.id, tenantId: ctx.tenant.id },
        data: { stockQuantity: counted.toFixed(4) },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: ctx.tenant.id,
          productId: product.id,
          type: StockMovementType.COUNT_ADJUSTMENT,
          quantity: diff.toFixed(4),
          unitCost: product.purchasePrice,
          notes: parsed.data.notes?.trim() || `Stok sayımı (${current.toFixed(2)} → ${counted.toFixed(2)})`,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "products",
        action: AuditAction.UPDATE,
        recordId: product.id,
        summary: `${product.code} stok sayım düzeltmesi: ${current.toFixed(2)} → ${counted.toFixed(2)}`,
      });
    });
  } catch (err) {
    if (err instanceof AccountingError) return { ok: false as const, error: err.message };
    console.error("Stok sayım hatası", err);
    return { ok: false as const, error: "Sayım kaydedilemedi." };
  }

  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

const updateProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2, "Ürün/Hizmet adı en az 2 karakter olmalıdır.").max(200),
  kind: z.enum(["COMMERCIAL_GOOD", "RAW_MATERIAL", "FINISHED_GOOD", "SERVICE"]),
  unit: z.string().trim().min(1, "Birim zorunludur.").max(20),
  vatRate: z.coerce.number().refine((v) => [0, 1, 10, 20].includes(v), "KDV oranı 0, 1, 10 ya da 20 olmalıdır."),
  criticalLevel: z.coerce.number().min(0),
  isActive: z.boolean(),
});

/**
 * Kart bilgilerini günceller (fiyat ayrı akıştır, geçmişi tutulur). Hareket görmüş kartın stok/hizmet türü
 * arasında geçiş yapılamaz; stoğu olan kart pasifleştirilemez.
 */
export async function updateProductAction(input: z.input<typeof updateProductSchema>) {
  const ctx = await requireTenantContext("product:manage");
  const parsed = updateProductSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz kart verisi." };
  }
  const d = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: d.id, tenantId: ctx.tenant.id },
        include: { _count: { select: { stockMovements: true, invoiceItems: true } } },
      });
      if (!product) throw new AccountingError("Kart bulunamadı.");
      const switchesStockTracking = (product.kind === "SERVICE") !== (d.kind === "SERVICE");
      if (switchesStockTracking && (product._count.stockMovements > 0 || product._count.invoiceItems > 0)) {
        throw new AccountingError("Hareket görmüş kart hizmet ↔ stok türleri arasında değiştirilemez.");
      }
      if (!d.isActive && !qty(product.stockQuantity).isZero()) {
        throw new AccountingError("Stoğu sıfır olmayan kart pasifleştirilemez; önce sayım düzeltmesi yapın.");
      }

      await tx.product.update({
        where: { id: product.id, tenantId: ctx.tenant.id },
        data: {
          name: d.name,
          kind: d.kind as ProductKind,
          unit: d.unit,
          vatRate: d.vatRate,
          criticalLevel: d.kind === "SERVICE" ? 0 : d.criticalLevel,
          isActive: d.isActive,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "products",
        action: AuditAction.UPDATE,
        recordId: product.id,
        summary: `${product.code} kartı güncellendi${d.isActive ? "" : " (pasif)"}`,
      });
    });
  } catch (err) {
    if (err instanceof AccountingError) return { ok: false as const, error: err.message };
    console.error("Stok kartı güncelleme hatası", err);
    return { ok: false as const, error: "Kart güncellenemedi." };
  }

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction, ProductionStatus, StockMovementType } from "@/generated/prisma/client";
import { AccountingError } from "@/lib/accounting/invoice-posting";
import { assertTenantRefs } from "@/lib/accounting/refs";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const recipeSchema = z.object({
  productId: z.string().min(1, "Mamul seçiniz."),
  name: z.string().min(2, "Reçete adı en az 2 karakter olmalıdır."),
  scrapRate: z.coerce.number().min(0).max(90),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        materialId: z.string().min(1),
        quantity: z.coerce.number().positive("Miktar sıfırdan büyük olmalıdır."),
      }),
    )
    .min(1, "En az bir hammadde ekleyiniz."),
});

const produceSchema = z.object({
  recipeId: z.string().min(1, "Reçete seçiniz."),
  quantity: z.coerce.number().positive("Üretim adedi sıfırdan büyük olmalıdır."),
  notes: z.string().optional(),
});

export async function createBomRecipeAction(input: z.infer<typeof recipeSchema>) {
  const ctx = await requireTenantContext("production:manage");
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz reçete verisi." };
  }

  const data = parsed.data;
  try {
    await assertTenantRefs(ctx.tenant.id, {
      productIds: [data.productId, ...data.items.map((item) => item.materialId)],
    });
  } catch (err) {
    if (err instanceof AccountingError) return { ok: false as const, error: err.message };
    throw err;
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.bomRecipe.create({
      data: {
        tenantId: ctx.tenant.id,
        productId: data.productId,
        name: data.name.trim(),
        scrapRate: data.scrapRate,
        notes: data.notes?.trim() || null,
        items: {
          create: data.items.map((item) => ({
            materialId: item.materialId,
            quantity: item.quantity,
          })),
        },
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "production",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Yeni üretim reçetesi oluşturuldu: ${created.name}`,
    });
  });

  revalidatePath("/dashboard/production");
  return { ok: true as const };
}

export async function executeProductionOrderAction(input: z.infer<typeof produceSchema>) {
  const ctx = await requireTenantContext("production:manage");
  const parsed = produceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz üretim verisi." };
  }

  const { recipeId, quantity, notes } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const recipe = await tx.bomRecipe.findFirst({
        where: { id: recipeId, tenantId: ctx.tenant.id },
        include: {
          product: true,
          items: { include: { material: true } },
        },
      });
      if (!recipe) throw new Error("Üretim reçetesi bulunamadı.");

      const scrapMultiplier = 1 + Number(recipe.scrapRate) / 100;
      let totalMaterialCost = 0;

      for (const item of recipe.items) {
        const requiredQty = Number(item.quantity) * quantity * scrapMultiplier;
        const available = Number(item.material.stockQuantity);
        if (available < requiredQty) {
          throw new Error(
            `${item.material.name} stoğu yetersiz (Gereken: ${requiredQty.toFixed(2)}, Mevcut: ${available.toFixed(2)})`,
          );
        }

        const unitCost = Number(item.material.purchasePrice);
        totalMaterialCost += requiredQty * unitCost;

        await tx.product.update({
          where: { id: item.materialId, tenantId: ctx.tenant.id },
          data: { stockQuantity: { decrement: requiredQty } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: ctx.tenant.id,
            productId: item.materialId,
            type: StockMovementType.PRODUCTION_CONSUME,
            quantity: -requiredQty,
            unitCost,
            referenceType: "PRODUCTION",
            referenceId: recipe.id,
            notes: `${recipe.name} üretimi (${quantity} ${recipe.product.unit})`,
          },
        });
      }

      const unitOutputCost = quantity > 0 ? totalMaterialCost / quantity : 0;
      await tx.product.update({
        where: { id: recipe.productId, tenantId: ctx.tenant.id },
        data: { stockQuantity: { increment: quantity } },
      });
      await tx.stockMovement.create({
        data: {
          tenantId: ctx.tenant.id,
          productId: recipe.productId,
          type: StockMovementType.PRODUCTION_OUTPUT,
          quantity,
          unitCost: unitOutputCost,
          referenceType: "PRODUCTION",
          referenceId: recipe.id,
          notes: `${recipe.name} mamul üretimi`,
        },
      });

      const order = await tx.productionOrder.create({
        data: {
          tenantId: ctx.tenant.id,
          recipeId: recipe.id,
          plannedQty: quantity,
          producedQty: quantity,
          status: ProductionStatus.COMPLETED,
          totalMaterialCost,
          producedAt: new Date(),
          notes: notes?.trim() || null,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "production",
        action: AuditAction.CREATE,
        recordId: order.id,
        summary: `Üretim tamamlandı: ${recipe.product.name} × ${quantity} (Maliyet: ${totalMaterialCost.toFixed(2)})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Üretim gerçekleştirilemedi." };
  }

  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/products");
  return { ok: true as const };
}

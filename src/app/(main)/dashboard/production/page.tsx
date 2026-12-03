import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { ProductionWorkspace } from "./_components/production-workspace";

export const metadata: Metadata = {
  title: `Üretim Yönetimi (MRP) | ${APP_CONFIG.name}`,
  description: "Üretim reçeteleri, fire hesaplama, malzeme ihtiyaç analizi ve üretim fişleri.",
  alternates: { canonical: "/dashboard/production" },
};

export default async function ProductionPage() {
  const ctx = await requireTenantContext("production:manage");

  const tenantId = ctx.tenant.id;
  const [products, recipes, orders] = await Promise.all([
    prisma.product.findMany({ where: { tenantId, isActive: true }, orderBy: { code: "asc" } }),
    prisma.bomRecipe.findMany({
      where: { tenantId },
      include: {
        product: { select: { name: true, unit: true } },
        items: { include: { material: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.productionOrder.findMany({
      where: { tenantId },
      include: { recipe: { include: { product: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <ProductionWorkspace
      dbReady
      products={products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        kind: p.kind,
        unit: p.unit,
        stockQuantity: Number(p.stockQuantity),
        purchasePrice: Number(p.purchasePrice),
      }))}
      recipes={recipes.map((r) => ({
        id: r.id,
        name: r.name,
        productId: r.productId,
        productName: r.product.name,
        productUnit: r.product.unit,
        scrapRate: Number(r.scrapRate),
        items: r.items.map((it) => ({
          materialId: it.materialId,
          materialName: it.material.name,
          materialUnit: it.material.unit,
          quantityPerUnit: Number(it.quantity),
          availableStock: Number(it.material.stockQuantity),
          unitCost: Number(it.material.purchasePrice),
        })),
      }))}
      orders={orders.map((o) => ({
        id: o.id,
        recipeName: o.recipe.name,
        productName: o.recipe.product.name,
        producedQty: Number(o.producedQty),
        totalMaterialCost: Number(o.totalMaterialCost),
        producedAt: o.producedAt ? fmtDate(o.producedAt) : fmtDate(o.createdAt),
      }))}
    />
  );
}

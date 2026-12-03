import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { ProductionWorkspace } from "./_components/production-workspace";

export const metadata: Metadata = {
  title: `Üretim Yönetimi (MRP) | ${APP_CONFIG.name}`,
  description: "Üretim reçeteleri, fire hesaplama, malzeme ihtiyaç analizi ve üretim fişleri.",
  alternates: { canonical: "/dashboard/production" },
};

export default async function ProductionPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <ProductionWorkspace
        dbReady={false}
        products={[
          {
            id: "p1",
            code: "MAM-200",
            name: "Endüstriyel Pompa X200",
            kind: "FINISHED_GOOD",
            unit: "Adet",
            stockQuantity: 3,
            purchasePrice: 18500,
          },
          {
            id: "m1",
            code: "HAM-01",
            name: "Paslanmaz Gövde",
            kind: "RAW_MATERIAL",
            unit: "Adet",
            stockQuantity: 25,
            purchasePrice: 6500,
          },
        ]}
        recipes={[
          {
            id: "bom1",
            name: "X200 Standart Montaj Reçetesi",
            productId: "p1",
            productName: "Endüstriyel Pompa X200",
            productUnit: "Adet",
            scrapRate: 2,
            items: [
              {
                materialId: "m1",
                materialName: "Paslanmaz Gövde",
                materialUnit: "Adet",
                quantityPerUnit: 1,
                availableStock: 25,
                unitCost: 6500,
              },
            ],
          },
        ]}
        orders={[
          {
            id: "po1",
            recipeName: "X200 Standart Montaj Reçetesi",
            productName: "Endüstriyel Pompa X200",
            producedQty: 5,
            totalMaterialCost: 33150,
            producedAt: "02.12.2026",
          },
        ]}
      />
    );
  }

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

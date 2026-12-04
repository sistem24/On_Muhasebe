import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { ProductsWorkspace } from "./_components/products-workspace";

export const metadata: Metadata = {
  title: `Stok & Hizmet | ${APP_CONFIG.name}`,
  description: "Stok ve hizmet kartları, fiyat değişiklik geçmişi, sayım ve kritik stok takibi.",
  alternates: { canonical: "/dashboard/products" },
};

export default async function ProductsPage() {
  const ctx = await requireTenantContext("product:manage");

  const tenantId = ctx.tenant.id;
  const [products, priceHistory, movements] = await Promise.all([
    prisma.product.findMany({ where: { tenantId }, orderBy: [{ isActive: "desc" }, { code: "asc" }] }),
    prisma.productPriceHistory.findMany({
      where: { tenantId },
      include: {
        product: { select: { code: true, name: true } },
        changedBy: { select: { name: true } },
      },
      orderBy: { changedAt: "desc" },
      take: 30,
    }),
    prisma.stockMovement.findMany({
      where: { tenantId },
      include: { product: { select: { code: true, name: true } } },
      orderBy: { movementDate: "desc" },
      take: 40,
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <ProductsWorkspace
      products={products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        kind: p.kind,
        unit: p.unit,
        purchasePrice: Number(p.purchasePrice),
        salePrice: Number(p.salePrice),
        vatRate: Number(p.vatRate),
        currency: p.currency,
        stockQuantity: Number(p.stockQuantity),
        isActive: p.isActive,
        criticalLevel: Number(p.criticalLevel),
      }))}
      priceHistory={priceHistory.map((h) => ({
        id: h.id,
        productCode: h.product.code,
        productName: h.product.name,
        oldPurchasePrice: Number(h.oldPurchasePrice),
        newPurchasePrice: Number(h.newPurchasePrice),
        oldSalePrice: Number(h.oldSalePrice),
        newSalePrice: Number(h.newSalePrice),
        changedBy: h.changedBy?.name ?? "Sistem",
        changedAt: fmtDate(h.changedAt),
      }))}
      movements={movements.map((m) => ({
        id: m.id,
        productCode: m.product.code,
        productName: m.product.name,
        type: m.type,
        quantity: Number(m.quantity),
        notes: m.notes,
        movementDate: fmtDate(m.movementDate),
      }))}
    />
  );
}

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { ProductsWorkspace } from "./_components/products-workspace";

export const metadata: Metadata = {
  title: `Stok & Hizmet | ${APP_CONFIG.name}`,
  description: "Stok ve hizmet kartları, fiyat değişiklik geçmişi, sayım ve kritik stok takibi.",
  alternates: { canonical: "/dashboard/products" },
};

export default async function ProductsPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <ProductsWorkspace
        dbReady={false}
        products={[
          {
            id: "p1",
            code: "STK-101",
            name: "Endüstriyel Pompa X200",
            kind: "FINISHED_GOOD",
            unit: "Adet",
            purchasePrice: 18500,
            salePrice: 29000,
            vatRate: 20,
            currency: "TRY",
            stockQuantity: 3,
            criticalLevel: 5,
          },
          {
            id: "p2",
            code: "HZM-001",
            name: "Yıllık Bakım & Kurulum Hizmeti",
            kind: "SERVICE",
            unit: "Saat",
            purchasePrice: 0,
            salePrice: 2500,
            vatRate: 20,
            currency: "TRY",
            stockQuantity: 0,
            criticalLevel: 0,
          },
        ]}
        priceHistory={[
          {
            id: "ph1",
            productCode: "STK-101",
            productName: "Endüstriyel Pompa X200",
            oldPurchasePrice: 17000,
            newPurchasePrice: 18500,
            oldSalePrice: 26500,
            newSalePrice: 29000,
            changedBy: "Demo Yönetici",
            changedAt: "01.12.2026",
          },
        ]}
        movements={[
          {
            id: "mv1",
            productCode: "STK-101",
            productName: "Endüstriyel Pompa X200",
            type: "OPENING",
            quantity: 3,
            notes: "Açılış stoğu",
            movementDate: "01.12.2026",
          },
        ]}
      />
    );
  }

  const tenantId = ctx.tenant.id;
  const [products, priceHistory, movements] = await Promise.all([
    prisma.product.findMany({ where: { tenantId, isActive: true }, orderBy: { code: "asc" } }),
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
      dbReady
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

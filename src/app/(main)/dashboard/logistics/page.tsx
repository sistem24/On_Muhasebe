import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { LogisticsWorkspace } from "./_components/logistics-workspace";

export const metadata: Metadata = {
  title: `Teklif, Sipariş & Sevkiyat | ${APP_CONFIG.name}`,
  description: "Teklif yönetimi, kârlılık analizi, siparişler, irsaliyeler ve kısmi faturalandırma.",
  alternates: {
    canonical: "/dashboard/logistics",
  },
};

/** Liste ekranlarında en yeni kayıtlar; eski belgeler raporlar ve cari ekstresinden izlenir. */
const LIST_LIMIT = 200;

export default async function LogisticsPage() {
  const ctx = await requireTenantContext("invoice:manage");

  const tenantId = ctx.tenant.id;
  const [counterparties, products, quotes, orders, waybills] = await Promise.all([
    prisma.counterparty.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, code: true, name: true, purchasePrice: true, salePrice: true, vatRate: true },
      orderBy: { code: "asc" },
    }),
    prisma.quote.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
    }),
    prisma.order.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
    }),
    prisma.waybill.findMany({
      where: { tenantId },
      include: {
        counterparty: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <LogisticsWorkspace
      counterparties={counterparties}
      products={products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        purchasePrice: Number(p.purchasePrice),
        salePrice: Number(p.salePrice),
        vatRate: Number(p.vatRate),
      }))}
      quotes={quotes.map((q) => ({
        id: q.id,
        quoteNumber: q.quoteNumber,
        counterpartyName: q.counterparty.name,
        issueDate: fmtDate(q.issueDate),
        validUntil: fmtDate(q.validUntil),
        status: q.status,
        rejectionReason: q.rejectionReason,
        totalAmount: Number(q.totalAmount),
        totalCost: Number(q.totalCost),
        profitMarginPct: Number(q.profitMarginPct),
      }))}
      orders={orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        direction: o.direction,
        counterpartyName: o.counterparty.name,
        orderDate: fmtDate(o.orderDate),
        status: o.status,
        totalAmount: Number(o.totalAmount),
      }))}
      waybills={waybills.map((w) => ({
        id: w.id,
        waybillNumber: w.waybillNumber,
        direction: w.direction,
        counterpartyName: w.counterparty.name,
        issueDate: fmtDate(w.issueDate),
        status: w.status,
        items: w.items.map((it) => ({
          id: it.id,
          productName: it.product.name,
          shippedQty: Number(it.shippedQty),
          invoicedQty: Number(it.invoicedQty),
          unitPrice: Number(it.unitPrice),
        })),
      }))}
    />
  );
}

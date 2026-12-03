import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { OrderStatus, QuoteStatus, TradeDirection, WaybillStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { LogisticsWorkspace } from "./_components/logistics-workspace";

export const metadata: Metadata = {
  title: `Teklif, Sipariş & Sevkiyat | ${APP_CONFIG.name}`,
  description: "Teklif yönetimi, kârlılık analizi, siparişler, irsaliyeler ve kısmi faturalandırma.",
  alternates: {
    canonical: "/dashboard/logistics",
  },
};

export default async function LogisticsPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <LogisticsWorkspace
        dbReady={false}
        counterparties={[{ id: "cp1", name: "Anadolu Makine Ltd." }]}
        products={[
          {
            id: "p1",
            code: "STK-101",
            name: "Endüstriyel Pompa X200",
            purchasePrice: 18500,
            salePrice: 29000,
            vatRate: 20,
          },
        ]}
        quotes={[
          {
            id: "q1",
            quoteNumber: "TKL-2026-004",
            counterpartyName: "Anadolu Makine Ltd.",
            issueDate: "01.12.2026",
            validUntil: "15.12.2026",
            status: QuoteStatus.APPROVED,
            rejectionReason: null,
            totalAmount: 174000,
            totalCost: 92500,
            profitMarginPct: 36.2,
          },
        ]}
        orders={[
          {
            id: "o1",
            orderNumber: "SPR-2026-011",
            direction: TradeDirection.SALES,
            counterpartyName: "Anadolu Makine Ltd.",
            orderDate: "02.12.2026",
            status: OrderStatus.OPEN,
            totalAmount: 174000,
          },
        ]}
        waybills={[
          {
            id: "w1",
            waybillNumber: "IRS-2026-008",
            direction: TradeDirection.SALES,
            counterpartyName: "Anadolu Makine Ltd.",
            issueDate: "03.12.2026",
            status: WaybillStatus.PARTIAL_INVOICED,
            items: [
              {
                id: "wi1",
                productName: "Endüstriyel Pompa X200",
                shippedQty: 5,
                invoicedQty: 3,
                unitPrice: 29000,
              },
            ],
          },
        ]}
      />
    );
  }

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
    }),
    prisma.order.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.waybill.findMany({
      where: { tenantId },
      include: {
        counterparty: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <LogisticsWorkspace
      dbReady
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

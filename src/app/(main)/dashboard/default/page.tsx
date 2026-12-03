import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { DashboardOverview } from "./_components/dashboard-overview";

export const metadata: Metadata = {
  title: `Kontrol Paneli | ${APP_CONFIG.name}`,
  description: "Satış, alış, tahsilat, nakit, kritik stok uyarıları ve işletme özeti.",
  alternates: {
    canonical: "/dashboard/default",
  },
};

export default async function DashboardDefaultPage() {
  const ctx = await requireTenantContext("dashboard:read");

  const tenantId = ctx.tenant.id;
  const [invoices, txs, cash, bank, expenses, products, counterpartyCount, employeeCount] = await Promise.all([
    prisma.invoice.findMany({ where: { tenantId, status: { not: "CANCELLED" } } }),
    prisma.financialTransaction.findMany({ where: { tenantId, isReversed: false } }),
    prisma.cashRegister.findMany({ where: { tenantId, isActive: true } }),
    prisma.bankAccount.findMany({ where: { tenantId, isActive: true } }),
    prisma.expense.findMany({ where: { tenantId } }),
    prisma.product.findMany({ where: { tenantId, isActive: true } }),
    prisma.counterparty.count({ where: { tenantId, isActive: true } }),
    prisma.employee.count({ where: { tenantId, isActive: true } }),
  ]);

  const totalSales = invoices.filter((i) => i.type === "SALES").reduce((s, i) => s + Number(i.grandTotal), 0);
  const totalPurchases = invoices.filter((i) => i.type === "PURCHASE").reduce((s, i) => s + Number(i.grandTotal), 0);
  const totalCollections = txs.filter((t) => t.type === "COLLECTION").reduce((s, t) => s + Number(t.amount), 0);
  const totalPayments = txs.filter((t) => t.type === "PAYMENT").reduce((s, t) => s + Number(t.amount), 0);
  const totalCashAndBank =
    cash.reduce((s, c) => s + Number(c.balance), 0) + bank.reduce((s, b) => s + Number(b.balance), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  const monthMap = new Map<string, { satis: number; alis: number }>();
  for (const inv of invoices) {
    const label = new Intl.DateTimeFormat("tr-TR", { month: "short" }).format(inv.issueDate);
    const cur = monthMap.get(label) ?? { satis: 0, alis: 0 };
    if (inv.type === "SALES") cur.satis += Number(inv.grandTotal);
    if (inv.type === "PURCHASE") cur.alis += Number(inv.grandTotal);
    monthMap.set(label, cur);
  }

  const criticalProducts = products
    .filter((p) => p.kind !== "SERVICE" && Number(p.stockQuantity) < Number(p.criticalLevel))
    .map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      stockQuantity: Number(p.stockQuantity),
      criticalLevel: Number(p.criticalLevel),
      unit: p.unit,
    }));

  return (
    <DashboardOverview
      data={{
        dbReady: true,
        totalSales,
        totalPurchases,
        totalCollections,
        totalPayments,
        totalCashAndBank,
        totalExpenses,
        counts: {
          counterparties: counterpartyCount,
          products: products.length,
          employees: employeeCount,
        },
        criticalProducts,
        monthlyComparison: Array.from(monthMap.entries()).map(([month, v]) => ({
          month,
          satis: v.satis,
          alis: v.alis,
        })),
      }}
    />
  );
}

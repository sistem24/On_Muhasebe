import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { dec } from "@/lib/accounting/money";
import { monthlySeries, summarizeInvoices } from "@/lib/accounting/reporting";
import { prisma } from "@/lib/prisma";
import { navItemsWithoutPermission } from "@/lib/rbac";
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
  // Yalnız gereken sütunlar seçilir; hareket ve gider toplamları veritabanında hesaplanır.
  const [invoices, txTotals, cash, bank, expenseTotals, products, counterpartyCount, employeeCount] = await Promise.all(
    [
      prisma.invoice.findMany({
        where: { tenantId, status: { notIn: ["CANCELLED", "DRAFT"] } },
        select: { type: true, status: true, issueDate: true, subtotal: true, discountTotal: true, exchangeRate: true },
      }),
      prisma.financialTransaction.groupBy({
        by: ["type"],
        where: { tenantId, isReversed: false, currency: "TRY", type: { in: ["COLLECTION", "PAYMENT"] } },
        _sum: { amount: true },
      }),
      prisma.cashRegister.findMany({ where: { tenantId, isActive: true, currency: "TRY" }, select: { balance: true } }),
      prisma.bankAccount.findMany({ where: { tenantId, isActive: true, currency: "TRY" }, select: { balance: true } }),
      prisma.expense.aggregate({ where: { tenantId, currency: "TRY" }, _sum: { amount: true } }),
      prisma.product.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, code: true, name: true, kind: true, unit: true, stockQuantity: true, criticalLevel: true },
      }),
      prisma.counterparty.count({ where: { tenantId, isActive: true } }),
      prisma.employee.count({ where: { tenantId, isActive: true } }),
    ],
  );

  // Satış/alış: KDV hariç, TL karşılığı, iadeler düşülmüş. Nakit akışı ve bakiyeler: yalnız TL hesaplar
  // (dövizli kasa/banka ve işlemler kur olmadan TL ile toplanmaz).
  const { netSales, netPurchases } = summarizeInvoices(invoices);
  const totalSales = netSales.toNumber();
  const totalPurchases = netPurchases.toNumber();
  const txSum = (type: "COLLECTION" | "PAYMENT") =>
    dec(String(txTotals.find((t) => t.type === type)?._sum.amount ?? 0)).toNumber();
  const totalCollections = txSum("COLLECTION");
  const totalPayments = txSum("PAYMENT");
  const totalCashAndBank = [...cash, ...bank].reduce((acc, r) => acc.plus(dec(String(r.balance))), dec(0)).toNumber();
  const totalExpenses = dec(String(expenseTotals._sum.amount ?? 0)).toNumber();
  const series = monthlySeries(invoices, 6);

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
      hiddenModules={[...ctx.tenant.hiddenModules, ...navItemsWithoutPermission(ctx.permissions)]}
      data={{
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
        monthlyComparison: series.map((p) => ({ month: p.label, satis: p.sales, alis: p.purchases })),
      }}
    />
  );
}

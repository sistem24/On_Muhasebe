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

  // Satış/alış: KDV hariç, TL karşılığı, iadeler düşülmüş. Nakit akışı ve bakiyeler: yalnız TL hesaplar
  // (dövizli kasa/banka ve işlemler kur olmadan TL ile toplanmaz).
  const { netSales, netPurchases } = summarizeInvoices(invoices);
  const totalSales = netSales.toNumber();
  const totalPurchases = netPurchases.toNumber();
  const sumTry = (rows: { currency: string; amount?: unknown; balance?: unknown }[], field: "amount" | "balance") =>
    rows.filter((r) => r.currency === "TRY").reduce((acc, r) => acc.plus(dec(String(r[field] ?? 0))), dec(0));
  const totalCollections = sumTry(
    txs.filter((t) => t.type === "COLLECTION"),
    "amount",
  ).toNumber();
  const totalPayments = sumTry(
    txs.filter((t) => t.type === "PAYMENT"),
    "amount",
  ).toNumber();
  const totalCashAndBank = sumTry(cash, "balance").plus(sumTry(bank, "balance")).toNumber();
  const totalExpenses = sumTry(expenses, "amount").toNumber();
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

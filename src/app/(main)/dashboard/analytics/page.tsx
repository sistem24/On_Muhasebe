import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { ReportsCenterView } from "./_components/reports-center-view";

export const metadata: Metadata = {
  title: `Rapor Merkezi | ${APP_CONFIG.name}`,
  description: "12 aylık kârlılık ve stok dengesi, satılan mal maliyeti ve yönetici raporları.",
  alternates: {
    canonical: "/dashboard/analytics",
  },
};

export default async function AnalyticsPage() {
  const ctx = await requireTenantContext("report:read");

  const tenantId = ctx.tenant.id;
  const [invoices, expenses, products, productionOrders, employeePayments, txs] = await Promise.all([
    prisma.invoice.findMany({
      where: { tenantId, status: { not: "CANCELLED" } },
      include: { counterparty: { select: { name: true } } },
      orderBy: { issueDate: "desc" },
    }),
    prisma.expense.findMany({ where: { tenantId }, orderBy: { expenseDate: "desc" } }),
    prisma.product.findMany({ where: { tenantId, isActive: true } }),
    prisma.productionOrder.findMany({ where: { tenantId, status: "COMPLETED" } }),
    prisma.employeePayment.findMany({
      where: { tenantId },
      include: { employee: { select: { firstName: true, lastName: true } } },
      orderBy: { paymentDate: "desc" },
    }),
    prisma.financialTransaction.findMany({
      where: { tenantId, isReversed: false },
      orderBy: { transactionDate: "desc" },
      take: 40,
    }),
  ]);

  const monthBuckets = new Map<string, { revenue: number; cogs: number; expenses: number }>();
  for (const inv of invoices) {
    const key = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" }).format(inv.issueDate);
    const cur = monthBuckets.get(key) ?? { revenue: 0, cogs: 0, expenses: 0 };
    if (inv.type === "SALES") cur.revenue += Number(inv.subtotal);
    if (inv.type === "PURCHASE") cur.cogs += Number(inv.subtotal);
    monthBuckets.set(key, cur);
  }
  for (const exp of expenses) {
    const key = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" }).format(exp.expenseDate);
    const cur = monthBuckets.get(key) ?? { revenue: 0, cogs: 0, expenses: 0 };
    cur.expenses += Number(exp.amount);
    monthBuckets.set(key, cur);
  }

  const monthlyProfit = Array.from(monthBuckets.entries()).map(([month, v]) => ({
    month,
    revenue: v.revenue,
    cogs: v.cogs,
    expenses: v.expenses,
    netProfit: v.revenue - v.cogs - v.expenses,
  }));

  const stockValuation = products
    .filter((p) => p.kind !== "SERVICE")
    .reduce((s, p) => s + Number(p.stockQuantity) * Number(p.purchasePrice), 0);
  const productionTotalCost = productionOrders.reduce((s, o) => s + Number(o.totalMaterialCost), 0);
  const payrollTotal = employeePayments.reduce((s, p) => s + Number(p.amount), 0);

  const salesInvoices = invoices.filter((i) => i.type === "SALES");
  const purchaseInvoices = invoices.filter((i) => i.type === "PURCHASE");
  const collections = txs.filter((t) => t.type === "COLLECTION");

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  const operations = [
    ...invoices.slice(0, 20).map((inv) => ({
      id: `inv-${inv.id}`,
      date: fmtDate(inv.issueDate),
      module: "Fatura",
      reference: inv.invoiceNumber,
      description: `${inv.counterparty.name} (${inv.type})`,
      amount: inv.type === "SALES" ? Number(inv.grandTotal) : -Number(inv.grandTotal),
    })),
    ...employeePayments.slice(0, 15).map((pay) => ({
      id: `pay-${pay.id}`,
      date: fmtDate(pay.paymentDate),
      module: "Personel",
      reference: pay.type,
      description: `${pay.employee.firstName} ${pay.employee.lastName}`,
      amount: -Number(pay.amount),
    })),
    ...expenses.slice(0, 15).map((exp) => ({
      id: `exp-${exp.id}`,
      date: fmtDate(exp.expenseDate),
      module: "Gider",
      reference: exp.paymentMethod,
      description: exp.title,
      amount: -Number(exp.amount),
    })),
  ];

  return (
    <ReportsCenterView
      data={{
        dbReady: true,
        stockValuation,
        productionTotalCost,
        payrollTotal,
        monthlyProfit,
        distributions: [
          {
            category: "Satış Faturaları",
            count: salesInvoices.length,
            totalAmount: salesInvoices.reduce((s, i) => s + Number(i.grandTotal), 0),
          },
          {
            category: "Alış Faturaları",
            count: purchaseInvoices.length,
            totalAmount: purchaseInvoices.reduce((s, i) => s + Number(i.grandTotal), 0),
          },
          {
            category: "Cari Tahsilatlar",
            count: collections.length,
            totalAmount: collections.reduce((s, t) => s + Number(t.amount), 0),
          },
          {
            category: "Şirket Giderleri",
            count: expenses.length,
            totalAmount: expenses.reduce((s, e) => s + Number(e.amount), 0),
          },
        ],
        operations,
      }}
    />
  );
}

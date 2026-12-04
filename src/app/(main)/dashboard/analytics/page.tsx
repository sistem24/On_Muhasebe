import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { dec } from "@/lib/accounting/money";
import { buildMonthFacts, vatSummary } from "@/lib/accounting/reporting";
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

  // Son 12 ay: KDV hariç, TL karşılığı, iadeler düşülmüş (reporting.ts). Gider yalnız TL.
  const now = new Date();
  const facts = buildMonthFacts(invoices, expenses, 12, now);
  const monthLabel = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" }).format(
      new Date(y ?? 0, (m ?? 1) - 1, 1),
    );
  };
  const monthlyProfit = facts.map((f) => ({
    month: monthLabel(f.key),
    revenue: f.sales,
    cogs: f.purchases,
    expenses: f.expenses,
    netProfit: dec(f.sales).minus(f.purchases).minus(f.expenses).toNumber(),
  }));

  // Son 6 ayın KDV özeti (ön bilgi).
  const vatRows = facts.slice(-6).map((f) => {
    const [y, m] = f.key.split("-").map(Number);
    const from = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, 1));
    const to = new Date(Date.UTC(y ?? 0, m ?? 1, 0, 23, 59, 59));
    const v = vatSummary(invoices, from, to);
    return {
      month: monthLabel(f.key),
      outputVat: v.outputVat.toNumber(),
      inputVat: v.inputVat.toNumber(),
      reverseChargeVat: v.reverseChargeVat.toNumber(),
      net: v.net.toNumber(),
    };
  });

  const stockValuation = products
    .filter((p) => p.kind !== "SERVICE")
    .reduce((s, p) => s + Number(p.stockQuantity) * Number(p.purchasePrice), 0);
  const productionTotalCost = productionOrders.reduce((s, o) => s + Number(o.totalMaterialCost), 0);
  const payrollTotal = employeePayments.reduce((s, p) => s + Number(p.amount), 0);

  const salesInvoices = invoices.filter((i) => i.type === "SALES");
  const purchaseInvoices = invoices.filter((i) => i.type === "PURCHASE");
  const collections = txs.filter((t) => t.type === "COLLECTION");

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);
  // Fatura tutarı: ödenecek (tevkifat düşülmüş) × kur → TL.
  const tryTotal = (rows: typeof invoices) =>
    rows
      .reduce((acc, i) => acc.plus(dec(i.payableTotal.toString()).times(dec(i.exchangeRate.toString()))), dec(0))
      .toNumber();

  const operationRows = [
    ...invoices.slice(0, 20).map((inv) => ({
      id: `inv-${inv.id}`,
      at: inv.issueDate,
      date: fmtDate(inv.issueDate),
      module: "Fatura",
      reference: inv.invoiceNumber,
      description: `${inv.counterparty.name} (${inv.type})`,
      amount: dec(inv.payableTotal)
        .times(dec(inv.exchangeRate))
        .times(inv.type === "SALES" || inv.type === "PURCHASE_RETURN" ? 1 : -1)
        .toNumber(),
    })),
    ...employeePayments.slice(0, 15).map((pay) => ({
      id: `pay-${pay.id}`,
      at: pay.paymentDate,
      date: fmtDate(pay.paymentDate),
      module: "Personel",
      reference: pay.type,
      description: `${pay.employee.firstName} ${pay.employee.lastName}`,
      amount: -Number(pay.amount),
    })),
    ...expenses.slice(0, 15).map((exp) => ({
      id: `exp-${exp.id}`,
      at: exp.expenseDate,
      date: fmtDate(exp.expenseDate),
      module: "Gider",
      reference: exp.paymentMethod,
      description: exp.title,
      amount: -Number(exp.amount),
    })),
  ];

  const operations = operationRows.sort((a, b) => b.at.getTime() - a.at.getTime()).map(({ at: _at, ...row }) => row);

  return (
    <ReportsCenterView
      data={{
        stockValuation,
        productionTotalCost,
        payrollTotal,
        monthlyProfit,
        vatRows,
        distributions: [
          {
            category: "Satış Faturaları",
            count: salesInvoices.length,
            totalAmount: tryTotal(salesInvoices),
          },
          {
            category: "Alış Faturaları",
            count: purchaseInvoices.length,
            totalAmount: tryTotal(purchaseInvoices),
          },
          {
            category: "Cari Tahsilatlar",
            count: collections.length,
            totalAmount: collections
              .filter((t) => t.currency === "TRY")
              .reduce((acc, t) => acc.plus(dec(t.amount.toString())), dec(0))
              .toNumber(),
          },
          {
            category: "Şirket Giderleri",
            count: expenses.length,
            totalAmount: expenses
              .filter((e) => e.currency === "TRY")
              .reduce((acc, e) => acc.plus(dec(e.amount.toString())), dec(0))
              .toNumber(),
          },
        ],
        operations,
      }}
    />
  );
}

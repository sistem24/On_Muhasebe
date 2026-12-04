import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { type DecimalValue, dec, money } from "@/lib/accounting/money";
import { buildMonthFacts } from "@/lib/accounting/reporting";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { ExecutivePulseView } from "./_components/executive-pulse-view";

export const metadata: Metadata = {
  title: `Patron Paneli (Firmanın Nabzı) | ${APP_CONFIG.name}`,
  description: "Üst yönetim finansal göstergeleri, dönemsel karşılaştırma ve canlı interaktif sunum modu.",
  alternates: { canonical: "/dashboard/executive" },
};

export default async function ExecutivePage() {
  const ctx = await requireTenantContext("dashboard:read");
  const tenantId = ctx.tenant.id;
  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 86400000);
  const since = new Date(now.getFullYear(), now.getMonth() - 35, 1);

  const [cash, bank, cheques, overdueInvoices, invoices, expenses, counterparties] = await Promise.all([
    prisma.cashRegister.findMany({ where: { tenantId, isActive: true, currency: "TRY" }, select: { balance: true } }),
    prisma.bankAccount.findMany({ where: { tenantId, isActive: true, currency: "TRY" }, select: { balance: true } }),
    prisma.cheque.findMany({
      where: { tenantId, direction: "GIVEN", status: "IN_PORTFOLIO", currency: "TRY", dueDate: { lte: in30Days } },
      select: { amount: true },
    }),
    prisma.invoice.findMany({
      where: { tenantId, type: "SALES", status: { in: ["POSTED", "PARTIAL_PAID"] }, dueDate: { lt: now } },
      select: { payableTotal: true, paidAmount: true, exchangeRate: true },
    }),
    prisma.invoice.findMany({
      where: { tenantId, status: { notIn: ["CANCELLED", "DRAFT"] }, issueDate: { gte: since } },
      select: { type: true, status: true, issueDate: true, subtotal: true, discountTotal: true, exchangeRate: true },
    }),
    prisma.expense.findMany({
      where: { tenantId, expenseDate: { gte: since } },
      select: { expenseDate: true, amount: true, currency: true },
    }),
    prisma.counterparty.findMany({ where: { tenantId, isActive: true, currency: "TRY" }, select: { balance: true } }),
  ]);

  const sum = (values: { toString(): string }[]) =>
    values.reduce<DecimalValue>((acc, v) => acc.plus(dec(v.toString())), dec(0));

  // Vadesi geçen alacak: kalan ödenecek tutarın TL karşılığı (tevkifat düşülmüş).
  const overdueReceivables = overdueInvoices.reduce<DecimalValue>(
    (acc, inv) => acc.plus(money(dec(inv.payableTotal).minus(dec(inv.paidAmount)).times(dec(inv.exchangeRate)))),
    dec(0),
  );

  return (
    <ExecutivePulseView
      data={{
        tenantName: ctx.tenant.name,
        cashBalance: sum(cash.map((c) => c.balance)).toNumber(),
        bankBalance: sum(bank.map((b) => b.balance)).toNumber(),
        chequesDue30Days: sum(cheques.map((c) => c.amount)).toNumber(),
        overdueReceivables: overdueReceivables.toNumber(),
        netCounterpartyBalance: sum(counterparties.map((c) => c.balance)).toNumber(),
        facts: buildMonthFacts(invoices, expenses, 36, now),
      }}
    />
  );
}

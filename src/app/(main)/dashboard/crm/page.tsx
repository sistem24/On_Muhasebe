import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { CrmWorkspace, type StatementEntry } from "./_components/crm-workspace";

export const metadata: Metadata = {
  title: `Cari Hesaplar | ${APP_CONFIG.name}`,
  description: "Cari kartlar, tahsilat, ödeme, yürüyen bakiyeli ekstre ve cari mutabakat yönetimi.",
  alternates: {
    canonical: "/dashboard/crm",
  },
};

export default async function CrmPage() {
  const ctx = await requireTenantContext("counterparty:manage");

  const tenantId = ctx.tenant.id;
  const [counterparties, cashRegisters, bankAccounts, invoices, transactions, reconciliations] = await Promise.all([
    prisma.counterparty.findMany({ where: { tenantId, isActive: true }, orderBy: { name: "asc" } }),
    prisma.cashRegister.findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true } }),
    prisma.bankAccount.findMany({ where: { tenantId, isActive: true }, select: { id: true, bankName: true } }),
    prisma.invoice.findMany({
      where: { tenantId, status: { not: "CANCELLED" } },
      include: { items: { include: { product: { select: { name: true } } } } },
      orderBy: { issueDate: "asc" },
    }),
    prisma.financialTransaction.findMany({
      where: { tenantId, counterpartyId: { not: null }, isReversed: false },
      orderBy: { transactionDate: "asc" },
    }),
    prisma.accountReconciliation.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  const statementEntries: StatementEntry[] = [
    ...invoices.map((inv) => {
      const isDebit = inv.type === "SALES" || inv.type === "PURCHASE_RETURN";
      const total = Number(inv.grandTotal);
      return {
        id: `inv-${inv.id}`,
        counterpartyId: inv.counterpartyId,
        date: fmtDate(inv.issueDate),
        documentNo: inv.invoiceNumber,
        description: `Fatura (${inv.type})`,
        debit: isDebit ? total : 0,
        credit: isDebit ? 0 : total,
        currency: inv.currency,
        items: inv.items.map((item) => ({
          productName: item.product.name,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          lineTotal: Number(item.lineTotal),
        })),
      };
    }),
    ...transactions
      .filter((tx) => tx.counterpartyId !== null)
      .map((tx) => ({
        id: `tx-${tx.id}`,
        counterpartyId: tx.counterpartyId as string,
        date: fmtDate(tx.transactionDate),
        documentNo: tx.method,
        description: tx.description ?? tx.type,
        debit: tx.type === "PAYMENT" ? Number(tx.amount) : 0,
        credit: tx.type === "COLLECTION" ? Number(tx.amount) : 0,
        currency: tx.currency,
      })),
  ];

  return (
    <CrmWorkspace
      dbReady
      counterparties={counterparties.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        type: c.type,
        currency: c.currency,
        email: c.email,
        phone: c.phone,
        balance: Number(c.balance),
      }))}
      cashRegisters={cashRegisters}
      bankAccounts={bankAccounts}
      openInvoices={invoices
        .filter((inv) => Number(inv.grandTotal) > Number(inv.paidAmount))
        .map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          counterpartyId: inv.counterpartyId,
          remaining: Number(inv.grandTotal) - Number(inv.paidAmount),
        }))}
      statements={statementEntries}
      reconciliations={reconciliations.map((r) => ({
        id: r.id,
        counterpartyName: r.counterparty.name,
        period: `${fmtDate(r.periodStart)} - ${fmtDate(r.periodEnd)}`,
        ourBalance: Number(r.ourBalance),
        reportedBalance: Number(r.reportedBalance),
        difference: Number(r.difference),
        documentNo: r.documentNo,
        status: r.status,
      }))}
    />
  );
}

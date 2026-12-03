import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { CrmWorkspace, type StatementEntry } from "./_components/crm-workspace";

export const metadata: Metadata = {
  title: `Cari Hesaplar | ${APP_CONFIG.name}`,
  description: "Cari kartlar, tahsilat, ödeme, yürüyen bakiyeli ekstre ve cari mutabakat yönetimi.",
  alternates: {
    canonical: "/dashboard/crm",
  },
};

export default async function CrmPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <CrmWorkspace
        dbReady={false}
        counterparties={[
          {
            id: "cp1",
            code: "CR-001",
            name: "Anadolu Makine Ltd.",
            type: "CUSTOMER",
            currency: "TRY",
            email: "finans@anadolumakine.com",
            phone: "+90 216 555 11 22",
            balance: 145000,
          },
          {
            id: "cp2",
            code: "CR-002",
            name: "Marmara Çelik A.Ş.",
            type: "SUPPLIER",
            currency: "TRY",
            email: "muhasebe@marmaracelik.com",
            phone: "+90 212 444 33 11",
            balance: -68500,
          },
        ]}
        cashRegisters={[{ id: "c1", name: "Merkez TL Kasası" }]}
        bankAccounts={[{ id: "b1", bankName: "Örnek İş Bankası" }]}
        openInvoices={[{ id: "inv1", invoiceNumber: "FTR-2026-001", counterpartyId: "cp1", remaining: 85000 }]}
        statements={[
          {
            id: "st1",
            counterpartyId: "cp1",
            date: "01.12.2026",
            documentNo: "FTR-2026-001",
            description: "Satış Faturası",
            debit: 145000,
            credit: 0,
            currency: "TRY",
            items: [{ productName: "Endüstriyel Pompa X200", quantity: 5, unitPrice: 29000, lineTotal: 145000 }],
          },
        ]}
        reconciliations={[
          {
            id: "rec1",
            counterpartyName: "Anadolu Makine Ltd.",
            period: "01.01.2026 - 03.12.2026",
            ourBalance: 145000,
            reportedBalance: 145000,
            difference: 0,
            documentNo: "MTB-2026-12",
            status: "MATCHED",
          },
        ]}
      />
    );
  }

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

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { ageOpenItems, remainingInCounterpartyCurrency } from "@/lib/accounting/counterparty-ledger";
import { money } from "@/lib/accounting/money";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { type AgingView, CrmWorkspace, type StatementEntry } from "./_components/crm-workspace";

export const metadata: Metadata = {
  title: `Cari Hesaplar | ${APP_CONFIG.name}`,
  description: "Cari kartlar, tahsilat, ödeme, yürüyen bakiyeli ekstre, vade yaşlandırma ve cari mutabakat.",
  alternates: {
    canonical: "/dashboard/crm",
  },
};

const INVOICE_LABEL = {
  SALES: "Satış faturası",
  PURCHASE: "Alış faturası",
  SALES_RETURN: "Satış iade faturası",
  PURCHASE_RETURN: "Alış iade faturası",
} as const;

const METHOD_LABEL: Record<string, string> = {
  CASH: "Nakit",
  EFT_WIRE: "EFT/Havale",
  CREDIT_CARD: "Kredi kartı",
  CHEQUE: "Çek",
  PROMISSORY_NOTE: "Senet",
};

export default async function CrmPage() {
  const ctx = await requireTenantContext("counterparty:manage");
  const tenantId = ctx.tenant.id;

  const [counterparties, cashRegisters, bankAccounts, invoices, transactions, reconciliations] = await Promise.all([
    prisma.counterparty.findMany({ where: { tenantId }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    prisma.cashRegister.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, currency: true },
    }),
    prisma.bankAccount.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, bankName: true, currency: true },
    }),
    prisma.invoice.findMany({
      where: { tenantId, status: { not: "CANCELLED" } },
      include: { items: { include: { product: { select: { name: true, unit: true } } } } },
    }),
    prisma.financialTransaction.findMany({
      where: { tenantId, counterpartyId: { not: null }, isReversed: false, type: { in: ["COLLECTION", "PAYMENT"] } },
    }),
    prisma.accountReconciliation.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  // Ekstre: tutarlar carinin dövizinde. Fatura → cariye yansıyan tutar (tevkifat düşülmüş, kurla çevrilmiş).
  const statements: StatementEntry[] = [
    ...invoices.map((inv) => {
      const isDebit = inv.type === "SALES" || inv.type === "PURCHASE_RETURN";
      const amount = Number(inv.counterpartyAmount);
      return {
        id: `inv-${inv.id}`,
        counterpartyId: inv.counterpartyId,
        dateIso: inv.issueDate.toISOString(),
        order: 0,
        documentNo: inv.invoiceNumber,
        description:
          inv.currency === "TRY"
            ? INVOICE_LABEL[inv.type]
            : `${INVOICE_LABEL[inv.type]} (${Number(inv.payableTotal).toFixed(2)} ${inv.currency} × ${Number(inv.exchangeRate)})`,
        debit: isDebit ? amount : 0,
        credit: isDebit ? 0 : amount,
        items: inv.items.map((item) => ({
          productName: item.description ?? item.product.name,
          quantity: Number(item.quantity),
          unit: item.product.unit,
          unitPrice: Number(item.unitPrice),
          lineTotal: Number(item.lineTotal),
          currency: inv.currency,
        })),
      };
    }),
    ...transactions.map((tx) => ({
      id: `tx-${tx.id}`,
      counterpartyId: tx.counterpartyId ?? "",
      dateIso: tx.transactionDate.toISOString(),
      order: 1,
      documentNo: METHOD_LABEL[tx.method] ?? tx.method,
      description: tx.description ?? (tx.type === "COLLECTION" ? "Tahsilat" : "Ödeme"),
      debit: tx.type === "PAYMENT" ? Number(tx.amount) : 0,
      credit: tx.type === "COLLECTION" ? Number(tx.amount) : 0,
    })),
  ];

  const openInvoices = invoices.filter(
    (inv) =>
      (inv.status === "POSTED" || inv.status === "PARTIAL_PAID") && money(inv.payableTotal).gt(money(inv.paidAmount)),
  );

  // Vade yaşlandırma (yalnız alacak tarafı: satış faturaları) — carinin dövizinde.
  const aging: Record<string, AgingView> = {};
  for (const cp of counterparties) {
    const items = openInvoices
      .filter((inv) => inv.counterpartyId === cp.id && inv.type === "SALES")
      .map((inv) => ({
        dueDate: inv.dueDate,
        issueDate: inv.issueDate,
        remaining: remainingInCounterpartyCurrency(inv),
      }));
    if (items.length === 0) continue;
    const a = ageOpenItems(items);
    aging[cp.id] = {
      notDue: a.notDue.toNumber(),
      days1to30: a.days1to30.toNumber(),
      days31to60: a.days31to60.toNumber(),
      days61to90: a.days61to90.toNumber(),
      over90: a.over90.toNumber(),
      overdue: a.overdue.toNumber(),
      total: a.total.toNumber(),
    };
  }

  return (
    <CrmWorkspace
      counterparties={counterparties.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        type: c.type,
        currency: c.currency,
        taxOffice: c.taxOffice ?? "",
        taxNumber: c.taxNumber ?? "",
        email: c.email ?? "",
        phone: c.phone ?? "",
        address: c.address ?? "",
        isActive: c.isActive,
        balance: Number(c.balance),
      }))}
      cashRegisters={cashRegisters}
      bankAccounts={bankAccounts}
      openInvoices={openInvoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        counterpartyId: inv.counterpartyId,
        type: inv.type,
        currency: inv.currency,
        remaining: money(inv.payableTotal).minus(money(inv.paidAmount)).toNumber(),
      }))}
      statements={statements}
      aging={aging}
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

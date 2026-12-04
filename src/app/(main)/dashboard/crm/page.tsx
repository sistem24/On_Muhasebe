import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { ageOpenItems, remainingInCounterpartyCurrency } from "@/lib/accounting/counterparty-ledger";
import { money } from "@/lib/accounting/money";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { type AgingView, CrmWorkspace } from "./_components/crm-workspace";
import { loadStatementEntries } from "./_components/statement-data";

export const metadata: Metadata = {
  title: `Cari Hesaplar | ${APP_CONFIG.name}`,
  description: "Cari kartlar, tahsilat, ödeme, yürüyen bakiyeli ekstre, vade yaşlandırma ve cari mutabakat.",
  alternates: {
    canonical: "/dashboard/crm",
  },
};

export default async function CrmPage() {
  const ctx = await requireTenantContext("counterparty:manage");
  const tenantId = ctx.tenant.id;

  const [counterparties, cashRegisters, bankAccounts, openInvoices, reconciliations] = await Promise.all([
    prisma.counterparty.findMany({ where: { tenantId }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    prisma.cashRegister.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, currency: true },
    }),
    prisma.bankAccount.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, bankName: true, currency: true },
    }),
    // Yalnız açık faturalar (tahsilat eşleştirme ve yaşlandırma için); ekstre cari seçildikçe ayrıca yüklenir.
    prisma.invoice.findMany({
      where: { tenantId, status: { in: ["POSTED", "PARTIAL_PAID"] } },
      select: {
        id: true,
        invoiceNumber: true,
        counterpartyId: true,
        type: true,
        currency: true,
        issueDate: true,
        dueDate: true,
        payableTotal: true,
        paidAmount: true,
        counterpartyAmount: true,
      },
    }),
    prisma.accountReconciliation.findMany({
      where: { tenantId },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  const outstanding = openInvoices.filter((inv) => money(inv.payableTotal).gt(money(inv.paidAmount)));
  const initialStatementCp = counterparties[0]?.id ?? "";
  const initialStatement = initialStatementCp ? await loadStatementEntries(tenantId, initialStatementCp) : [];

  // Vade yaşlandırma (yalnız alacak tarafı: satış faturaları) — carinin dövizinde.
  const aging: Record<string, AgingView> = {};
  for (const cp of counterparties) {
    const items = outstanding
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
      openInvoices={outstanding.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        counterpartyId: inv.counterpartyId,
        type: inv.type,
        currency: inv.currency,
        remaining: money(inv.payableTotal).minus(money(inv.paidAmount)).toNumber(),
      }))}
      initialStatement={{ counterpartyId: initialStatementCp, entries: initialStatement }}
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

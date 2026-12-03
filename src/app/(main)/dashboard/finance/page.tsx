import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { ChequeStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { FinanceWorkspace } from "./_components/finance-workspace";

export const metadata: Metadata = {
  title: `Finans, Kasa & Banka | ${APP_CONFIG.name}`,
  description: "Çoklu kasa, banka hesapları, virman, çek portföyü, gider yönetimi ve TCMB döviz kurları.",
  alternates: {
    canonical: "/dashboard/finance",
  },
};

export default async function FinancePage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <FinanceWorkspace
        dbReady={false}
        cashRegisters={[{ id: "c1", name: "Merkez TL Kasası", currency: "TRY", balance: 48500 }]}
        bankAccounts={[
          {
            id: "b1",
            bankName: "Örnek İş Bankası",
            branch: "Kadıköy",
            iban: "TR1200064...",
            currency: "TRY",
            balance: 285400,
          },
        ]}
        transactions={[
          {
            id: "tx1",
            type: "CASH_IN",
            method: "CASH",
            amount: 15000,
            currency: "TRY",
            accountLabel: "Merkez TL Kasası",
            description: "Örnek nakit tahsilat",
            transactionDate: "03.12.2026",
            isReversed: false,
          },
        ]}
        cheques={[
          {
            id: "ch1",
            direction: "PORTFOLIO",
            chequeNumber: "ÇK-2026-019",
            bankName: "Garanti BBVA",
            dueDate: "28.12.2026",
            amount: 42000,
            currency: "TRY",
            status: ChequeStatus.IN_PORTFOLIO,
            counterpartyName: "Anadolu Makine Ltd.",
          },
        ]}
        expenses={[
          {
            id: "ex1",
            categoryName: "Kira",
            title: "Aralık Ofis Kirası",
            amount: 24000,
            currency: "TRY",
            expenseDate: "01.12.2026",
            paymentMethod: "EFT_WIRE",
          },
        ]}
        expenseCategories={[
          { id: "cat1", name: "Kira" },
          { id: "cat2", name: "İletişim & İnternet" },
        ]}
        counterparties={[{ id: "cp1", name: "Anadolu Makine Ltd." }]}
        rates={[
          {
            id: "r1",
            currencyCode: "USD",
            buyingRate: 34.82,
            sellingRate: 34.91,
            effectiveDate: "03.12.2026",
            source: "TCMB",
          },
          {
            id: "r2",
            currencyCode: "EUR",
            buyingRate: 36.74,
            sellingRate: 36.85,
            effectiveDate: "03.12.2026",
            source: "TCMB",
          },
        ]}
      />
    );
  }

  const tenantId = ctx.tenant.id;
  const [cashRegisters, bankAccounts, transactions, cheques, expenses, expenseCategories, counterparties, rates] =
    await Promise.all([
      prisma.cashRegister.findMany({ where: { tenantId, isActive: true }, orderBy: { name: "asc" } }),
      prisma.bankAccount.findMany({ where: { tenantId, isActive: true }, orderBy: { bankName: "asc" } }),
      prisma.financialTransaction.findMany({
        where: { tenantId },
        include: {
          cashRegister: { select: { name: true } },
          bankAccount: { select: { bankName: true } },
        },
        orderBy: { transactionDate: "desc" },
        take: 40,
      }),
      prisma.cheque.findMany({
        where: { tenantId },
        include: { counterparty: { select: { name: true } } },
        orderBy: { dueDate: "asc" },
        take: 40,
      }),
      prisma.expense.findMany({
        where: { tenantId },
        include: { category: { select: { name: true } } },
        orderBy: { expenseDate: "desc" },
        take: 40,
      }),
      prisma.expenseCategory.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.counterparty.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.currencyRate.findMany({
        where: { tenantId },
        orderBy: [{ effectiveDate: "desc" }, { currencyCode: "asc" }],
        take: 20,
      }),
    ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <FinanceWorkspace
      dbReady
      cashRegisters={cashRegisters.map((c) => ({
        id: c.id,
        name: c.name,
        currency: c.currency,
        balance: Number(c.balance),
      }))}
      bankAccounts={bankAccounts.map((b) => ({
        id: b.id,
        bankName: b.bankName,
        branch: b.branch,
        iban: b.iban,
        currency: b.currency,
        balance: Number(b.balance),
      }))}
      transactions={transactions.map((t) => ({
        id: t.id,
        type: t.type,
        method: t.method,
        amount: Number(t.amount),
        currency: t.currency,
        accountLabel: t.cashRegister?.name ?? t.bankAccount?.bankName ?? "Transfer",
        description: t.description,
        transactionDate: fmtDate(t.transactionDate),
        isReversed: t.isReversed,
      }))}
      cheques={cheques.map((ch) => ({
        id: ch.id,
        direction: ch.direction,
        chequeNumber: ch.chequeNumber,
        bankName: ch.bankName,
        dueDate: fmtDate(ch.dueDate),
        amount: Number(ch.amount),
        currency: ch.currency,
        status: ch.status,
        counterpartyName: ch.counterparty?.name ?? null,
      }))}
      expenses={expenses.map((e) => ({
        id: e.id,
        categoryName: e.category.name,
        title: e.title,
        amount: Number(e.amount),
        currency: e.currency,
        expenseDate: fmtDate(e.expenseDate),
        paymentMethod: e.paymentMethod,
      }))}
      expenseCategories={expenseCategories}
      counterparties={counterparties}
      rates={rates.map((r) => ({
        id: r.id,
        currencyCode: r.currencyCode,
        buyingRate: Number(r.buyingRate),
        sellingRate: Number(r.sellingRate),
        effectiveDate: fmtDate(r.effectiveDate),
        source: r.source,
      }))}
    />
  );
}

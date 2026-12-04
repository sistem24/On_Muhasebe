"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  type ChequeDirection,
  CurrencyRateSource,
  FinancialTxType,
  PaymentMethod,
} from "@/generated/prisma/client";
import { CHEQUE_ACTION_LABEL, registerCheque, transitionCheque } from "@/lib/accounting/cheques";
import { AccountingError, revertPaymentOnInvoice } from "@/lib/accounting/invoice-posting";
import { money } from "@/lib/accounting/money";
import { adjustTreasury, pickAccount, sameAccount, type TreasuryAccount } from "@/lib/accounting/treasury";
import { writeAuditLogTx } from "@/lib/audit";
import { fetchTcmbTodayRates } from "@/lib/currency";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const cashSchema = z.object({
  name: z.string().min(2, "Kasa adı en az 2 karakter olmalıdır."),
  currency: z.enum(["TRY", "USD", "EUR"]),
  openingBalance: z.coerce.number().min(0, "Açılış bakiyesi negatif olamaz."),
});

const bankSchema = z.object({
  bankName: z.string().min(2, "Banka adı en az 2 karakter olmalıdır."),
  branch: z.string().optional(),
  iban: z.string().optional(),
  currency: z.enum(["TRY", "USD", "EUR"]),
  openingBalance: z.coerce.number().min(0, "Açılış bakiyesi negatif olamaz."),
});

const txSchema = z.object({
  type: z.enum(["CASH_IN", "CASH_OUT", "BANK_IN", "BANK_OUT", "TRANSFER"]),
  amount: z.coerce.number().positive("Tutar sıfırdan büyük olmalıdır."),
  currency: z.enum(["TRY", "USD", "EUR"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  targetCashRegisterId: z.string().optional(),
  targetBankAccountId: z.string().optional(),
  description: z.string().min(2, "Açıklama giriniz."),
});

const chequeSchema = z.object({
  direction: z.enum(["PORTFOLIO", "GIVEN"]),
  chequeNumber: z.string().min(2, "Çek numarası zorunludur."),
  bankName: z.string().min(2, "Banka adı zorunludur."),
  dueDate: z.string().min(1, "Vade tarihi zorunludur."),
  amount: z.coerce.number().positive("Tutar sıfırdan büyük olmalıdır."),
  currency: z.enum(["TRY", "USD", "EUR"]),
  counterpartyId: z.string().min(1, "Çekin cari hesabını seçiniz."),
  notes: z.string().optional(),
});

const expenseSchema = z.object({
  categoryId: z.string().min(1, "Gider kategorisi seçiniz."),
  title: z.string().min(2, "Gider başlığı zorunludur."),
  amount: z.coerce.number().positive("Tutar sıfırdan büyük olmalıdır."),
  currency: z.enum(["TRY", "USD", "EUR"]),
  expenseDate: z.string().min(1, "Gider tarihi zorunludur."),
  paymentMethod: z.enum(["CASH", "EFT_WIRE", "CREDIT_CARD"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  description: z.string().optional(),
});

const manualRateSchema = z.object({
  currencyCode: z.enum(["USD", "EUR", "GBP"]),
  buyingRate: z.coerce.number().positive("Alış kuru sıfırdan büyük olmalıdır."),
  sellingRate: z.coerce.number().positive("Satış kuru sıfırdan büyük olmalıdır."),
});

export async function createCashRegisterAction(input: z.infer<typeof cashSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = cashSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz kasa verisi." };
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.cashRegister.create({
      data: {
        tenantId: ctx.tenant.id,
        name: parsed.data.name.trim(),
        currency: parsed.data.currency,
        openingBalance: parsed.data.openingBalance,
        balance: parsed.data.openingBalance,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "finance",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Yeni kasa oluşturuldu: ${created.name}`,
    });
  });

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function createBankAccountAction(input: z.infer<typeof bankSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = bankSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz banka verisi." };
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.bankAccount.create({
      data: {
        tenantId: ctx.tenant.id,
        bankName: parsed.data.bankName.trim(),
        branch: parsed.data.branch?.trim() || null,
        iban: parsed.data.iban?.trim() || null,
        currency: parsed.data.currency,
        openingBalance: parsed.data.openingBalance,
        balance: parsed.data.openingBalance,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "finance",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Yeni banka hesabı oluşturuldu: ${created.bankName}`,
    });
  });

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function createFinancialTxAction(input: z.infer<typeof txSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = txSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz işlem verisi." };
  }

  const {
    type,
    amount,
    currency,
    cashRegisterId,
    bankAccountId,
    targetCashRegisterId,
    targetBankAccountId,
    description,
  } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const value = money(amount);
      let source: TreasuryAccount | null = null;
      let target: TreasuryAccount | null = null;

      if (type === "CASH_IN" || type === "CASH_OUT") {
        if (!cashRegisterId) throw new AccountingError("Kasa seçimi zorunludur.");
        source = { kind: "cash", id: cashRegisterId };
        await adjustTreasury(tx, ctx.tenant.id, source, type === "CASH_IN" ? value : value.negated(), currency);
      } else if (type === "BANK_IN" || type === "BANK_OUT") {
        if (!bankAccountId) throw new AccountingError("Banka hesabı seçimi zorunludur.");
        source = { kind: "bank", id: bankAccountId };
        await adjustTreasury(tx, ctx.tenant.id, source, type === "BANK_IN" ? value : value.negated(), currency);
      } else {
        // Virman: tek kaynak → tek hedef, aynı döviz (kur olmadan dövizler arası aktarım yapılmaz).
        source = pickAccount(cashRegisterId, bankAccountId, "Kaynak");
        target = pickAccount(targetCashRegisterId, targetBankAccountId, "Hedef");
        if (sameAccount(source, target)) throw new AccountingError("Kaynak ve hedef aynı hesap olamaz.");
        await adjustTreasury(tx, ctx.tenant.id, source, value.negated(), currency);
        await adjustTreasury(tx, ctx.tenant.id, target, value, currency);
      }

      const method = source.kind === "cash" ? PaymentMethod.CASH : PaymentMethod.EFT_WIRE;
      const created = await tx.financialTransaction.create({
        data: {
          tenantId: ctx.tenant.id,
          type: type as FinancialTxType,
          method,
          amount: value.toFixed(2),
          currency,
          cashRegisterId: source.kind === "cash" ? source.id : null,
          bankAccountId: source.kind === "bank" ? source.id : null,
          targetCashRegisterId: target?.kind === "cash" ? target.id : null,
          targetBankAccountId: target?.kind === "bank" ? target.id : null,
          description: description.trim(),
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "finance",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Finans hareketi (${type}): ${amount} ${currency} — ${description.trim()}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: financeMessage(err, "İşlem kaydedilemedi.") };
  }

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function reverseFinancialTxAction(txId: string) {
  const ctx = await requireTenantContext("finance:manage");

  try {
    await prisma.$transaction(async (tx) => {
      const record = await tx.financialTransaction.findFirst({
        where: { id: txId, tenantId: ctx.tenant.id },
      });
      if (!record) throw new Error("Hareket bulunamadı.");
      if (record.isReversed) throw new Error("Bu hareket zaten geri alınmış.");
      if (record.chequeId) {
        throw new AccountingError("Çek hareketleri Çek İşlemleri sekmesinden (karşılıksız / tahsil) yönetilir.");
      }

      const amount = Number(record.amount);

      if (record.type === "CASH_IN" || record.type === "COLLECTION") {
        if (record.cashRegisterId) {
          await tx.cashRegister.update({
            where: { id: record.cashRegisterId, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
        if (record.bankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.bankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
      } else if (record.type === "CASH_OUT" || record.type === "PAYMENT" || record.type === "EXPENSE") {
        if (record.cashRegisterId) {
          await tx.cashRegister.update({
            where: { id: record.cashRegisterId, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
        if (record.bankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.bankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
      } else if (record.type === "BANK_IN") {
        if (record.bankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.bankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
      } else if (record.type === "BANK_OUT") {
        if (record.bankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.bankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
      } else if (record.type === "TRANSFER") {
        if (record.cashRegisterId) {
          await tx.cashRegister.update({
            where: { id: record.cashRegisterId, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
        if (record.bankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.bankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
        if (record.targetCashRegisterId) {
          await tx.cashRegister.update({
            where: { id: record.targetCashRegisterId, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
        if (record.targetBankAccountId) {
          await tx.bankAccount.update({
            where: { id: record.targetBankAccountId, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
      }

      if (record.counterpartyId) {
        const balanceReverse = record.type === "COLLECTION" ? amount : record.type === "PAYMENT" ? -amount : 0;
        if (balanceReverse !== 0) {
          await tx.counterparty.update({
            where: { id: record.counterpartyId, tenantId: ctx.tenant.id },
            data: { balance: { increment: balanceReverse } },
          });
        }
      }

      if (record.invoiceId && (record.type === "COLLECTION" || record.type === "PAYMENT")) {
        const invoice = await tx.invoice.findFirst({ where: { id: record.invoiceId, tenantId: ctx.tenant.id } });
        if (invoice) {
          await tx.invoice.update({
            where: { id: invoice.id, tenantId: ctx.tenant.id },
            data: revertPaymentOnInvoice(invoice, record.amount.toString()),
          });
        }
      }

      await tx.financialTransaction.update({
        where: { id: record.id, tenantId: ctx.tenant.id },
        data: { isReversed: true },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "finance",
        action: AuditAction.DELETE,
        recordId: record.id,
        summary: `Finans hareketi geri alındı (${record.type}): ${amount} ${record.currency}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Hareket geri alınamadı." };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

export async function createChequeAction(input: z.input<typeof chequeSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = chequeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz çek verisi." };
  }
  const d = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const cheque = await registerCheque(tx, {
        tenantId: ctx.tenant.id,
        direction: d.direction as ChequeDirection,
        chequeNumber: d.chequeNumber,
        bankName: d.bankName,
        dueDate: new Date(d.dueDate),
        amount: d.amount,
        currency: d.currency,
        counterpartyId: d.counterpartyId,
        notes: d.notes,
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "finance",
        action: AuditAction.CREATE,
        recordId: cheque.id,
        summary: `${d.direction === "PORTFOLIO" ? "Alınan" : "Verilen"} çek: ${cheque.chequeNumber} (${d.amount} ${d.currency})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: financeMessage(err, "Çek kaydedilemedi.") };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

const chequeTransitionSchema = z.object({
  chequeId: z.string().min(1),
  action: z.enum(["COLLECT", "ENDORSE", "BOUNCE", "PAY"]),
  /** "cash:<id>" | "bank:<id>" */
  account: z.string().optional(),
  endorseToCounterpartyId: z.string().optional(),
});

/** Çek durum geçişi (tahsil, ciro, karşılıksız, ödeme) ve muhasebe etkileri. */
export async function transitionChequeAction(input: z.input<typeof chequeTransitionSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = chequeTransitionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz çek işlemi." };
  }
  const d = parsed.data;
  let account: TreasuryAccount | undefined;
  if (d.account?.startsWith("cash:")) account = { kind: "cash", id: d.account.slice(5) };
  else if (d.account?.startsWith("bank:")) account = { kind: "bank", id: d.account.slice(5) };

  try {
    await prisma.$transaction(async (tx) => {
      const cheque = await transitionCheque(tx, ctx.tenant.id, d.chequeId, d.action, {
        account,
        endorseToCounterpartyId: d.endorseToCounterpartyId,
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "finance",
        action: AuditAction.UPDATE,
        recordId: cheque.id,
        summary: `${cheque.chequeNumber} nolu çek: ${CHEQUE_ACTION_LABEL[d.action]}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: financeMessage(err, "Çek işlemi kaydedilemedi.") };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

export async function createExpenseAction(input: z.infer<typeof expenseSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz gider verisi." };
  }

  const data = parsed.data;
  if (data.paymentMethod === "CASH" && !data.cashRegisterId) {
    return { ok: false as const, error: "Nakit gider için kasa seçimi zorunludur." };
  }
  const category = await prisma.expenseCategory.findFirst({
    where: { id: data.categoryId, tenantId: ctx.tenant.id },
    select: { id: true },
  });
  if (!category) {
    return { ok: false as const, error: "Gider kategorisi bulunamadı." };
  }
  if (data.paymentMethod !== "CASH" && !data.bankAccountId) {
    return { ok: false as const, error: "Banka/Kart gideri için banka hesabı seçimi zorunludur." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const value = money(data.amount);
      const account: TreasuryAccount =
        data.paymentMethod === "CASH"
          ? { kind: "cash", id: data.cashRegisterId ?? "" }
          : { kind: "bank", id: data.bankAccountId ?? "" };
      await adjustTreasury(tx, ctx.tenant.id, account, value.negated(), data.currency);

      const expense = await tx.expense.create({
        data: {
          tenantId: ctx.tenant.id,
          categoryId: data.categoryId,
          title: data.title.trim(),
          amount: value.toFixed(2),
          currency: data.currency,
          expenseDate: new Date(data.expenseDate),
          paymentMethod: data.paymentMethod as PaymentMethod,
          cashRegisterId: account.kind === "cash" ? account.id : null,
          bankAccountId: account.kind === "bank" ? account.id : null,
          description: data.description?.trim() || null,
        },
      });

      await tx.financialTransaction.create({
        data: {
          tenantId: ctx.tenant.id,
          type: FinancialTxType.EXPENSE,
          method: data.paymentMethod as PaymentMethod,
          amount: value.toFixed(2),
          currency: data.currency,
          cashRegisterId: account.kind === "cash" ? account.id : null,
          bankAccountId: account.kind === "bank" ? account.id : null,
          expenseId: expense.id,
          description: `Gider: ${expense.title}`,
          transactionDate: new Date(data.expenseDate),
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "finance",
        action: AuditAction.CREATE,
        recordId: expense.id,
        summary: `Gider eklendi: ${expense.title} (${value.toFixed(2)} ${data.currency})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: financeMessage(err, "Gider kaydedilemedi.") };
  }

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function syncTcmbRatesAction() {
  const ctx = await requireTenantContext("finance:manage");

  try {
    const rates = await fetchTcmbTodayRates();
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    await prisma.$transaction(async (tx) => {
      for (const rate of rates) {
        await tx.currencyRate.upsert({
          where: {
            tenantId_currencyCode_effectiveDate_source: {
              tenantId: ctx.tenant.id,
              currencyCode: rate.currencyCode,
              effectiveDate: today,
              source: CurrencyRateSource.TCMB,
            },
          },
          update: {
            buyingRate: rate.buyingRate,
            sellingRate: rate.sellingRate,
          },
          create: {
            tenantId: ctx.tenant.id,
            currencyCode: rate.currencyCode,
            buyingRate: rate.buyingRate,
            sellingRate: rate.sellingRate,
            effectiveDate: today,
            source: CurrencyRateSource.TCMB,
          },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "currency",
        action: AuditAction.UPDATE,
        recordId: today.toISOString().slice(0, 10),
        summary: `TCMB günlük döviz kurları güncellendi (${rates.map((r) => r.currencyCode).join(", ")})`,
      });
    });

    revalidatePath("/dashboard/finance");
    return { ok: true as const, count: rates.length };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "TCMB kurları alınamadı." };
  }
}

export async function upsertManualRateAction(input: z.infer<typeof manualRateSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = manualRateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz kur verisi." };
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  await prisma.$transaction(async (tx) => {
    await tx.currencyRate.upsert({
      where: {
        tenantId_currencyCode_effectiveDate_source: {
          tenantId: ctx.tenant.id,
          currencyCode: parsed.data.currencyCode,
          effectiveDate: today,
          source: CurrencyRateSource.MANUAL,
        },
      },
      update: {
        buyingRate: parsed.data.buyingRate,
        sellingRate: parsed.data.sellingRate,
      },
      create: {
        tenantId: ctx.tenant.id,
        currencyCode: parsed.data.currencyCode,
        buyingRate: parsed.data.buyingRate,
        sellingRate: parsed.data.sellingRate,
        effectiveDate: today,
        source: CurrencyRateSource.MANUAL,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "currency",
      action: AuditAction.CREATE,
      recordId: parsed.data.currencyCode,
      summary: `Manuel kur girildi: ${parsed.data.currencyCode} Alış ${parsed.data.buyingRate} / Satış ${parsed.data.sellingRate}`,
    });
  });

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

function financeMessage(err: unknown, fallback: string): string {
  if (err instanceof AccountingError) return err.message;
  console.error(fallback, err);
  return fallback;
}

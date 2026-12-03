"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  type ChequeDirection,
  ChequeStatus,
  CurrencyRateSource,
  FinancialTxType,
  PaymentMethod,
} from "@/generated/prisma/client";
import { revertPaymentOnInvoice } from "@/lib/accounting/invoice-posting";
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
  counterpartyId: z.string().optional(),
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
      if (type === "CASH_IN" || type === "CASH_OUT") {
        if (!cashRegisterId) throw new Error("Kasa seçimi zorunludur.");
        const cash = await tx.cashRegister.findFirst({ where: { id: cashRegisterId, tenantId: ctx.tenant.id } });
        if (!cash) throw new Error("Kasa bulunamadı.");
        const delta = type === "CASH_IN" ? amount : -amount;
        await tx.cashRegister.update({
          where: { id: cash.id, tenantId: ctx.tenant.id },
          data: { balance: { increment: delta } },
        });
      } else if (type === "BANK_IN" || type === "BANK_OUT") {
        if (!bankAccountId) throw new Error("Banka hesabı seçimi zorunludur.");
        const bank = await tx.bankAccount.findFirst({ where: { id: bankAccountId, tenantId: ctx.tenant.id } });
        if (!bank) throw new Error("Banka hesabı bulunamadı.");
        const delta = type === "BANK_IN" ? amount : -amount;
        await tx.bankAccount.update({
          where: { id: bank.id, tenantId: ctx.tenant.id },
          data: { balance: { increment: delta } },
        });
      } else {
        if (!cashRegisterId && !bankAccountId) throw new Error("Kaynak kasa veya banka seçiniz.");
        if (!targetCashRegisterId && !targetBankAccountId) throw new Error("Hedef kasa veya banka seçiniz.");
        if (cashRegisterId && cashRegisterId === targetCashRegisterId) throw new Error("Kaynak ve hedef aynı olamaz.");
        if (bankAccountId && bankAccountId === targetBankAccountId) throw new Error("Kaynak ve hedef aynı olamaz.");

        if (cashRegisterId) {
          const srcCash = await tx.cashRegister.findFirst({ where: { id: cashRegisterId, tenantId: ctx.tenant.id } });
          if (!srcCash) throw new Error("Kaynak kasa bulunamadı.");
          await tx.cashRegister.update({
            where: { id: srcCash.id, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
        if (bankAccountId) {
          const srcBank = await tx.bankAccount.findFirst({ where: { id: bankAccountId, tenantId: ctx.tenant.id } });
          if (!srcBank) throw new Error("Kaynak banka bulunamadı.");
          await tx.bankAccount.update({
            where: { id: srcBank.id, tenantId: ctx.tenant.id },
            data: { balance: { decrement: amount } },
          });
        }
        if (targetCashRegisterId) {
          const dstCash = await tx.cashRegister.findFirst({
            where: { id: targetCashRegisterId, tenantId: ctx.tenant.id },
          });
          if (!dstCash) throw new Error("Hedef kasa bulunamadı.");
          await tx.cashRegister.update({
            where: { id: dstCash.id, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
        if (targetBankAccountId) {
          const dstBank = await tx.bankAccount.findFirst({
            where: { id: targetBankAccountId, tenantId: ctx.tenant.id },
          });
          if (!dstBank) throw new Error("Hedef banka bulunamadı.");
          await tx.bankAccount.update({
            where: { id: dstBank.id, tenantId: ctx.tenant.id },
            data: { balance: { increment: amount } },
          });
        }
      }

      const method = cashRegisterId && !bankAccountId ? PaymentMethod.CASH : PaymentMethod.EFT_WIRE;
      const created = await tx.financialTransaction.create({
        data: {
          tenantId: ctx.tenant.id,
          type: type as FinancialTxType,
          method,
          amount,
          currency,
          cashRegisterId: cashRegisterId || null,
          bankAccountId: bankAccountId || null,
          targetCashRegisterId: targetCashRegisterId || null,
          targetBankAccountId: targetBankAccountId || null,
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
    return { ok: false as const, error: err instanceof Error ? err.message : "İşlem kaydedilemedi." };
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

export async function createChequeAction(input: z.infer<typeof chequeSchema>) {
  const ctx = await requireTenantContext("finance:manage");
  const parsed = chequeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz çek verisi." };
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.cheque.create({
      data: {
        tenantId: ctx.tenant.id,
        direction: parsed.data.direction as ChequeDirection,
        chequeNumber: parsed.data.chequeNumber.trim(),
        bankName: parsed.data.bankName.trim(),
        dueDate: new Date(parsed.data.dueDate),
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        status: ChequeStatus.IN_PORTFOLIO,
        counterpartyId: parsed.data.counterpartyId || null,
        notes: parsed.data.notes?.trim() || null,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "finance",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Yeni çek kaydı: ${created.chequeNumber} (${parsed.data.amount} ${created.currency})`,
    });
  });

  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function updateChequeStatusAction(chequeId: string, status: ChequeStatus) {
  const ctx = await requireTenantContext("finance:manage");

  const cheque = await prisma.cheque.findFirst({ where: { id: chequeId, tenantId: ctx.tenant.id } });
  if (!cheque) {
    return { ok: false as const, error: "Çek kaydı bulunamadı." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.cheque.update({ where: { id: cheque.id, tenantId: ctx.tenant.id }, data: { status } });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "finance",
      action: AuditAction.UPDATE,
      recordId: cheque.id,
      summary: `${cheque.chequeNumber} nolu çek durumu güncellendi: ${status}`,
    });
  });

  revalidatePath("/dashboard/finance");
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

  await prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        tenantId: ctx.tenant.id,
        categoryId: data.categoryId,
        title: data.title.trim(),
        amount: data.amount,
        currency: data.currency,
        expenseDate: new Date(data.expenseDate),
        paymentMethod: data.paymentMethod as PaymentMethod,
        cashRegisterId: data.paymentMethod === "CASH" ? data.cashRegisterId : null,
        bankAccountId: data.paymentMethod !== "CASH" ? data.bankAccountId : null,
        description: data.description?.trim() || null,
      },
    });

    if (data.paymentMethod === "CASH" && data.cashRegisterId) {
      await tx.cashRegister.update({
        where: { id: data.cashRegisterId, tenantId: ctx.tenant.id },
        data: { balance: { decrement: data.amount } },
      });
    } else if (data.bankAccountId) {
      await tx.bankAccount.update({
        where: { id: data.bankAccountId, tenantId: ctx.tenant.id },
        data: { balance: { decrement: data.amount } },
      });
    }

    await tx.financialTransaction.create({
      data: {
        tenantId: ctx.tenant.id,
        type: FinancialTxType.EXPENSE,
        method: data.paymentMethod as PaymentMethod,
        amount: data.amount,
        currency: data.currency,
        cashRegisterId: data.paymentMethod === "CASH" ? data.cashRegisterId : null,
        bankAccountId: data.paymentMethod !== "CASH" ? data.bankAccountId : null,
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
      summary: `Gider eklendi: ${expense.title} (${data.amount} ${data.currency})`,
    });
  });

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

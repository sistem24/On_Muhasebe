"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  AuditAction,
  type CounterpartyType,
  FinancialTxType,
  type PaymentMethod,
  type ReconciliationStatus,
} from "@/generated/prisma/client";
import { isUniqueViolation, nextCounterpartyCode } from "@/lib/accounting/codes";
import { AccountingError, applyPaymentToInvoice } from "@/lib/accounting/invoice-posting";
import { money } from "@/lib/accounting/money";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const taxNumberField = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[0-9]{10,11}$/.test(v), "VKN 10, TCKN 11 haneli olmalıdır.")
  .optional();

const counterpartySchema = z.object({
  /** Boş bırakılırsa türüne göre otomatik verilir (C-0001, S-0001, K-0001). */
  code: z.string().trim().max(20).optional(),
  name: z.string().trim().min(2, "Cari unvanı en az 2 karakter olmalıdır.").max(200),
  type: z.enum(["CUSTOMER", "SUPPLIER", "BOTH"]),
  currency: z.enum(["TRY", "USD", "EUR"]),
  taxOffice: z.string().trim().max(80).optional(),
  taxNumber: taxNumberField,
  email: z.email("Geçerli bir e-posta giriniz.").or(z.literal("")).optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(400).optional(),
});

const updateCounterpartySchema = counterpartySchema.omit({ code: true }).extend({
  id: z.string().min(1),
  isActive: z.boolean(),
});

const settlementSchema = z.object({
  counterpartyId: z.string().min(1, "Cari seçimi zorunludur."),
  direction: z.enum(["COLLECTION", "PAYMENT"]),
  method: z.enum(["CASH", "EFT_WIRE", "CREDIT_CARD"]),
  amount: z.coerce.number().positive("Tutar sıfırdan büyük olmalıdır."),
  currency: z.enum(["TRY", "USD", "EUR"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  invoiceId: z.string().optional(),
  description: z.string().optional(),
});

const reconciliationSchema = z.object({
  counterpartyId: z.string().min(1, "Cari seçimi zorunludur."),
  periodStart: z.string().min(1, "Başlangıç tarihi zorunludur."),
  periodEnd: z.string().min(1, "Bitiş tarihi zorunludur."),
  reportedBalance: z.coerce.number(),
  documentNo: z.string().optional(),
  status: z.enum(["PENDING", "MATCHED", "DISPUTED"]),
  notes: z.string().optional(),
});

export async function createCounterpartyAction(input: z.infer<typeof counterpartySchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = counterpartySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz cari verisi." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const code = parsed.data.code?.toUpperCase() || (await nextCounterpartyCode(tx, ctx.tenant.id, parsed.data.type));
      const created = await tx.counterparty.create({
        data: {
          tenantId: ctx.tenant.id,
          code,
          name: parsed.data.name.trim(),
          type: parsed.data.type as CounterpartyType,
          currency: parsed.data.currency,
          taxOffice: parsed.data.taxOffice?.trim() || null,
          taxNumber: parsed.data.taxNumber?.trim() || null,
          email: parsed.data.email?.trim() || null,
          phone: parsed.data.phone?.trim() || null,
          address: parsed.data.address?.trim() || null,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "crm",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Yeni cari kart açıldı: ${created.code} - ${created.name}`,
      });
    });
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false as const, error: "Bu cari kodu zaten kullanılıyor." };
    console.error("Cari oluşturma hatası", err);
    return { ok: false as const, error: "Cari kart oluşturulamadı." };
  }

  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

/** Cari kartı günceller. Hareket görmüş carinin dövizi değiştirilemez (bakiye o dövizde tutulur). */
export async function updateCounterpartyAction(input: z.input<typeof updateCounterpartySchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = updateCounterpartySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz cari verisi." };
  }
  const d = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.counterparty.findFirst({
        where: { id: d.id, tenantId: ctx.tenant.id },
        include: { _count: { select: { invoices: true, transactions: true } } },
      });
      if (!current) throw new AccountingError("Cari kart bulunamadı.");
      if (current.currency !== d.currency && (current._count.invoices > 0 || current._count.transactions > 0)) {
        throw new AccountingError("Hareket görmüş carinin para birimi değiştirilemez.");
      }
      if (!d.isActive && !money(current.balance).isZero()) {
        throw new AccountingError("Bakiyesi sıfır olmayan cari pasifleştirilemez.");
      }

      await tx.counterparty.update({
        where: { id: current.id, tenantId: ctx.tenant.id },
        data: {
          name: d.name,
          type: d.type as CounterpartyType,
          currency: d.currency,
          taxOffice: d.taxOffice || null,
          taxNumber: d.taxNumber || null,
          email: d.email || null,
          phone: d.phone || null,
          address: d.address || null,
          isActive: d.isActive,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "crm",
        action: AuditAction.UPDATE,
        recordId: current.id,
        summary: `Cari kart güncellendi: ${current.code} - ${d.name}${d.isActive ? "" : " (pasif)"}`,
      });
    });
  } catch (err) {
    if (err instanceof AccountingError) return { ok: false as const, error: err.message };
    console.error("Cari güncelleme hatası", err);
    return { ok: false as const, error: "Cari kart güncellenemedi." };
  }

  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

export async function createCounterpartySettlementAction(input: z.infer<typeof settlementSchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = settlementSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz tahsilat/ödeme verisi." };
  }

  const data = parsed.data;
  if (data.method === "CASH" && !data.cashRegisterId) {
    return { ok: false as const, error: "Nakit işlem için kasa seçimi zorunludur." };
  }
  if (data.method !== "CASH" && !data.bankAccountId) {
    return { ok: false as const, error: "EFT/Havale veya Kredi Kartı için banka hesabı seçimi zorunludur." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const counterparty = await tx.counterparty.findFirst({
        where: { id: data.counterpartyId, tenantId: ctx.tenant.id },
      });
      if (!counterparty) throw new AccountingError("Cari kart bulunamadı.");
      if (counterparty.currency !== data.currency) {
        throw new AccountingError(
          `Cari hesap ${counterparty.currency} cinsinden; ${data.currency} işlem bu cariye kaydedilemez.`,
        );
      }
      const amount = money(data.amount);
      const signed = data.direction === "COLLECTION" ? amount : amount.negated();

      if (data.method === "CASH" && data.cashRegisterId) {
        const cash = await tx.cashRegister.findFirst({
          where: { id: data.cashRegisterId, tenantId: ctx.tenant.id },
        });
        if (!cash) throw new AccountingError("Kasa bulunamadı.");
        if (cash.currency !== data.currency) throw new AccountingError(`Seçilen kasa ${cash.currency} cinsinden.`);
        await tx.cashRegister.update({
          where: { id: cash.id, tenantId: ctx.tenant.id },
          data: { balance: { increment: signed.toFixed(2) } },
        });
      } else if (data.bankAccountId) {
        const bank = await tx.bankAccount.findFirst({
          where: { id: data.bankAccountId, tenantId: ctx.tenant.id },
        });
        if (!bank) throw new AccountingError("Banka hesabı bulunamadı.");
        if (bank.currency !== data.currency)
          throw new AccountingError(`Seçilen banka hesabı ${bank.currency} cinsinden.`);
        await tx.bankAccount.update({
          where: { id: bank.id, tenantId: ctx.tenant.id },
          data: { balance: { increment: signed.toFixed(2) } },
        });
      }

      // Alacak bakiyesi (+) iken tahsilat düşer (-), ödeme (+) artırır
      await tx.counterparty.update({
        where: { id: counterparty.id, tenantId: ctx.tenant.id },
        data: { balance: { increment: signed.negated().toFixed(2) } },
      });

      if (data.invoiceId) {
        const invoice = await tx.invoice.findFirst({
          where: { id: data.invoiceId, tenantId: ctx.tenant.id, counterpartyId: counterparty.id },
        });
        if (!invoice) throw new AccountingError("Fatura bulunamadı.");
        if (invoice.currency !== data.currency) {
          throw new AccountingError(`Fatura ${invoice.currency} cinsinden; tahsilat/ödeme de aynı dövizde olmalı.`);
        }
        const expectsCollection = invoice.type === "SALES" || invoice.type === "PURCHASE_RETURN";
        if (expectsCollection !== (data.direction === "COLLECTION")) {
          throw new AccountingError(
            expectsCollection ? "Bu fatura için tahsilat girilmelidir." : "Bu fatura için ödeme girilmelidir.",
          );
        }
        const next = applyPaymentToInvoice(invoice, amount.toFixed(2));
        await tx.invoice.update({
          where: { id: invoice.id, tenantId: ctx.tenant.id },
          data: next,
        });
      }

      const created = await tx.financialTransaction.create({
        data: {
          tenantId: ctx.tenant.id,
          type: data.direction === "COLLECTION" ? FinancialTxType.COLLECTION : FinancialTxType.PAYMENT,
          method: data.method as PaymentMethod,
          amount: amount.toFixed(2),
          currency: data.currency,
          cashRegisterId: data.method === "CASH" ? data.cashRegisterId : null,
          bankAccountId: data.method !== "CASH" ? data.bankAccountId : null,
          counterpartyId: counterparty.id,
          invoiceId: data.invoiceId || null,
          description:
            data.description?.trim() ||
            `${counterparty.name} — ${data.direction === "COLLECTION" ? "Tahsilat" : "Cari Ödeme"}`,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "crm",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `${counterparty.name} için ${data.direction === "COLLECTION" ? "tahsilat" : "ödeme"}: ${data.amount} ${data.currency}`,
      });
    });
  } catch (err) {
    if (err instanceof AccountingError) return { ok: false as const, error: err.message };
    console.error("Cari tahsilat/ödeme hatası", err);
    return { ok: false as const, error: "İşlem kaydedilemedi." };
  }

  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

export async function createReconciliationAction(input: z.infer<typeof reconciliationSchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = reconciliationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz mutabakat verisi." };
  }

  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const counterparty = await tx.counterparty.findFirst({
        where: { id: data.counterpartyId, tenantId: ctx.tenant.id },
      });
      if (!counterparty) throw new Error("Cari kart bulunamadı.");

      const ourBalance = Number(counterparty.balance);
      const difference = ourBalance - data.reportedBalance;

      const created = await tx.accountReconciliation.create({
        data: {
          tenantId: ctx.tenant.id,
          counterpartyId: counterparty.id,
          periodStart: new Date(data.periodStart),
          periodEnd: new Date(data.periodEnd),
          ourBalance,
          reportedBalance: data.reportedBalance,
          difference,
          documentNo: data.documentNo?.trim() || null,
          status: data.status as ReconciliationStatus,
          notes: data.notes?.trim() || null,
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "crm",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `${counterparty.name} cari mutabakatı kaydedildi (Fark: ${difference.toFixed(2)})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Mutabakat kaydedilemedi." };
  }

  revalidatePath("/dashboard/crm");
  return { ok: true as const };
}

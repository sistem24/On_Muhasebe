"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  type AttendanceStatus,
  AuditAction,
  type EmployeePaymentType,
  FinancialTxType,
  LeaveStatus,
  type LeaveType,
  type PaymentMethod,
} from "@/generated/prisma/client";
import { AccountingError } from "@/lib/accounting/invoice-posting";
import { money } from "@/lib/accounting/money";
import { adjustTreasury, type TreasuryAccount } from "@/lib/accounting/treasury";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const employeeSchema = z.object({
  firstName: z.string().min(2, "Ad en az 2 karakter olmalıdır."),
  lastName: z.string().min(2, "Soyad en az 2 karakter olmalıdır."),
  title: z.string().optional(),
  email: z.string().email("Geçerli e-posta giriniz.").or(z.literal("")).optional(),
  phone: z.string().optional(),
  hireDate: z.string().min(1, "İşe giriş tarihi zorunludur."),
  netSalary: z.coerce.number().min(0),
  leaveCarryOver: z.coerce.number().min(0),
});

const paymentSchema = z.object({
  employeeId: z.string().min(1),
  type: z.enum(["SALARY", "ADVANCE", "BONUS"]),
  amount: z.coerce.number().positive("Tutar sıfırdan büyük olmalıdır."),
  paymentDate: z.string().min(1),
  method: z.enum(["CASH", "EFT_WIRE", "CREDIT_CARD"]),
  cashRegisterId: z.string().optional(),
  bankAccountId: z.string().optional(),
  notes: z.string().optional(),
});

const bulkAttendanceSchema = z.object({
  date: z.string().min(1),
  status: z.enum(["WORKED", "HOLIDAY", "ANNUAL_LEAVE", "SICK_LEAVE", "ABSENT"]),
  workedHours: z.coerce.number().min(0).max(24),
  overtimeHours: z.coerce.number().min(0).max(16),
  employeeIds: z.array(z.string()).min(1, "En az bir personel seçiniz."),
});

const leaveSchema = z.object({
  employeeId: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  daysCount: z.coerce.number().positive("Gün sayısı sıfırdan büyük olmalıdır."),
  leaveType: z.enum(["ANNUAL", "SICK", "EXCUSE", "UNPAID"]),
  notes: z.string().optional(),
});

function computeAnnualLeaveEntitlement(hireDate: Date): number {
  const years = (Date.now() - hireDate.getTime()) / (365.25 * 86400000);
  if (years < 1) return 0;
  if (years < 5) return 14;
  if (years < 15) return 20;
  return 26;
}

export async function createEmployeeAction(input: z.infer<typeof employeeSchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz personel verisi." };
  }

  const d = parsed.data;
  const hire = new Date(d.hireDate);
  const entitled = computeAnnualLeaveEntitlement(hire);
  const initialBalance = entitled + d.leaveCarryOver;

  await prisma.$transaction(async (tx) => {
    const created = await tx.employee.create({
      data: {
        tenantId: ctx.tenant.id,
        firstName: d.firstName.trim(),
        lastName: d.lastName.trim(),
        title: d.title?.trim() || null,
        email: d.email?.trim() || null,
        phone: d.phone?.trim() || null,
        hireDate: hire,
        netSalary: d.netSalary,
        leaveCarryOver: d.leaveCarryOver,
        leaveBalanceDays: initialBalance,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "hr",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Personel eklendi: ${created.firstName} ${created.lastName}`,
    });
  });

  revalidatePath("/dashboard/hr");
  return { ok: true as const };
}

export async function createEmployeePaymentAction(input: z.infer<typeof paymentSchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz ödeme verisi." };
  }

  const d = parsed.data;
  if (d.method === "CASH" && !d.cashRegisterId) {
    return { ok: false as const, error: "Nakit ödeme için kasa seçimi zorunludur." };
  }
  if (d.method !== "CASH" && !d.bankAccountId) {
    return { ok: false as const, error: "Banka/Kart ödemesi için banka hesabı seçimi zorunludur." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: d.employeeId, tenantId: ctx.tenant.id } });
      if (!emp) throw new AccountingError("Personel bulunamadı.");

      // Personel ödemeleri TL; kasa eksiye düşemez, hesap dövizi TL olmalı.
      const account: TreasuryAccount =
        d.method === "CASH"
          ? { kind: "cash", id: d.cashRegisterId ?? "" }
          : { kind: "bank", id: d.bankAccountId ?? "" };
      await adjustTreasury(tx, ctx.tenant.id, account, money(d.amount).negated(), "TRY");

      const payment = await tx.employeePayment.create({
        data: {
          tenantId: ctx.tenant.id,
          employeeId: emp.id,
          type: d.type as EmployeePaymentType,
          amount: d.amount,
          paymentDate: new Date(d.paymentDate),
          method: d.method as PaymentMethod,
          cashRegisterId: d.method === "CASH" ? d.cashRegisterId : null,
          bankAccountId: d.method !== "CASH" ? d.bankAccountId : null,
          notes: d.notes?.trim() || null,
        },
      });

      await tx.financialTransaction.create({
        data: {
          tenantId: ctx.tenant.id,
          type: FinancialTxType.PAYMENT,
          method: d.method as PaymentMethod,
          amount: d.amount,
          currency: "TRY",
          cashRegisterId: d.method === "CASH" ? d.cashRegisterId : null,
          bankAccountId: d.method !== "CASH" ? d.bankAccountId : null,
          description: `Personel ${d.type}: ${emp.firstName} ${emp.lastName}`,
          transactionDate: new Date(d.paymentDate),
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "hr",
        action: AuditAction.CREATE,
        recordId: payment.id,
        summary: `${emp.firstName} ${emp.lastName} için ${d.type} ödemesi: ${d.amount} TRY`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Ödeme kaydedilemedi." };
  }

  revalidatePath("/dashboard/hr");
  revalidatePath("/dashboard/finance");
  return { ok: true as const };
}

export async function recordBulkAttendanceAction(input: z.infer<typeof bulkAttendanceSchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = bulkAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz yoklama verisi." };
  }

  const d = parsed.data;
  const targetDate = new Date(d.date);
  targetDate.setUTCHours(0, 0, 0, 0);

  await prisma.$transaction(async (tx) => {
    for (const empId of d.employeeIds) {
      await tx.attendanceRecord.upsert({
        where: {
          tenantId_employeeId_date: {
            tenantId: ctx.tenant.id,
            employeeId: empId,
            date: targetDate,
          },
        },
        update: {
          status: d.status as AttendanceStatus,
          workedHours: d.workedHours,
          overtimeHours: d.overtimeHours,
        },
        create: {
          tenantId: ctx.tenant.id,
          employeeId: empId,
          date: targetDate,
          status: d.status as AttendanceStatus,
          workedHours: d.workedHours,
          overtimeHours: d.overtimeHours,
        },
      });
    }

    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "hr",
      action: AuditAction.UPDATE,
      recordId: d.date,
      summary: `${d.date} tarihli toplu yoklama alındı (${d.employeeIds.length} personel — ${d.status})`,
    });
  });

  revalidatePath("/dashboard/hr");
  return { ok: true as const };
}

export async function createLeaveRecordAction(input: z.infer<typeof leaveSchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = leaveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz izin verisi." };
  }

  const d = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: d.employeeId, tenantId: ctx.tenant.id } });
      if (!emp) throw new Error("Personel bulunamadı.");

      const created = await tx.leaveRecord.create({
        data: {
          tenantId: ctx.tenant.id,
          employeeId: emp.id,
          startDate: new Date(d.startDate),
          endDate: new Date(d.endDate),
          daysCount: d.daysCount,
          leaveType: d.leaveType as LeaveType,
          status: LeaveStatus.APPROVED,
          notes: d.notes?.trim() || null,
        },
      });

      if (d.leaveType === "ANNUAL") {
        await tx.employee.update({
          where: { id: emp.id, tenantId: ctx.tenant.id },
          data: { leaveBalanceDays: { decrement: d.daysCount } },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "hr",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `${emp.firstName} ${emp.lastName} için ${d.daysCount} gün izin kaydedildi (${d.leaveType})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "İzin kaydedilemedi." };
  }

  revalidatePath("/dashboard/hr");
  return { ok: true as const };
}

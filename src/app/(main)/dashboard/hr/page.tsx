import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { AttendanceStatus, EmployeePaymentType, LeaveType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { HrWorkspace } from "./_components/hr-workspace";

export const metadata: Metadata = {
  title: `Personel & Bordro | ${APP_CONFIG.name}`,
  description: "Personel kartları, maaş/avans ödemeleri, toplu yoklama, aylık puantaj ve yıllık izin yönetimi.",
  alternates: {
    canonical: "/dashboard/hr",
  },
};

function calcEntitledDays(hireDate: Date): number {
  const years = (Date.now() - hireDate.getTime()) / (365.25 * 86400000);
  if (years < 1) return 0;
  if (years < 5) return 14;
  if (years < 15) return 20;
  return 26;
}

export default async function HrPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayDay = Number(todayIso.slice(8, 10));
    return (
      <HrWorkspace
        dbReady={false}
        employees={[
          {
            id: "e1",
            fullName: "Deniz Yılmaz",
            title: "Üretim Müdürü",
            hireDate: "15.03.2022",
            netSalary: 58000,
            entitledDays: 14,
            carryOverDays: 3,
            usedAnnualDays: 4,
            remainingLeaveDays: 13,
          },
        ]}
        payments={[
          {
            id: "pay1",
            employeeName: "Deniz Yılmaz",
            type: EmployeePaymentType.SALARY,
            amount: 58000,
            paymentDate: "01.12.2026",
            method: "EFT_WIRE",
          },
        ]}
        attendance={[
          {
            id: "att1",
            employeeId: "e1",
            employeeName: "Deniz Yılmaz",
            isoDate: todayIso,
            dayOfMonth: todayDay,
            status: AttendanceStatus.WORKED,
            workedHours: 8,
            overtimeHours: 1.5,
          },
        ]}
        leaves={[
          {
            id: "lv1",
            employeeName: "Deniz Yılmaz",
            leaveType: LeaveType.ANNUAL,
            startDate: "10.08.2026",
            endDate: "14.08.2026",
            daysCount: 4,
          },
        ]}
        cashRegisters={[{ id: "c1", name: "Merkez TL Kasası" }]}
        bankAccounts={[{ id: "b1", bankName: "Örnek İş Bankası" }]}
      />
    );
  }

  const tenantId = ctx.tenant.id;
  const [employees, payments, attendance, leaves, cashRegisters, bankAccounts] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      include: { leaves: { where: { leaveType: LeaveType.ANNUAL, status: "APPROVED" } } },
      orderBy: { firstName: "asc" },
    }),
    prisma.employeePayment.findMany({
      where: { tenantId },
      include: { employee: { select: { firstName: true, lastName: true } } },
      orderBy: { paymentDate: "desc" },
      take: 30,
    }),
    prisma.attendanceRecord.findMany({
      where: { tenantId },
      include: { employee: { select: { firstName: true, lastName: true } } },
      orderBy: { date: "desc" },
      take: 400,
    }),
    prisma.leaveRecord.findMany({
      where: { tenantId },
      include: { employee: { select: { firstName: true, lastName: true } } },
      orderBy: { startDate: "desc" },
      take: 30,
    }),
    prisma.cashRegister.findMany({ where: { tenantId, isActive: true }, select: { id: true, name: true } }),
    prisma.bankAccount.findMany({ where: { tenantId, isActive: true }, select: { id: true, bankName: true } }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <HrWorkspace
      dbReady
      employees={employees.map((e) => {
        const entitled = calcEntitledDays(e.hireDate);
        const used = e.leaves.reduce((s, l) => s + Number(l.daysCount), 0);
        return {
          id: e.id,
          fullName: `${e.firstName} ${e.lastName}`,
          title: e.title,
          hireDate: fmtDate(e.hireDate),
          netSalary: Number(e.netSalary),
          entitledDays: entitled,
          carryOverDays: Number(e.leaveCarryOver),
          usedAnnualDays: used,
          remainingLeaveDays: Number(e.leaveBalanceDays),
        };
      })}
      payments={payments.map((p) => ({
        id: p.id,
        employeeName: `${p.employee.firstName} ${p.employee.lastName}`,
        type: p.type,
        amount: Number(p.amount),
        paymentDate: fmtDate(p.paymentDate),
        method: p.method,
      }))}
      attendance={attendance.map((a) => {
        const isoDate = a.date.toISOString().slice(0, 10);
        return {
          id: a.id,
          employeeId: a.employeeId,
          employeeName: `${a.employee.firstName} ${a.employee.lastName}`,
          isoDate,
          dayOfMonth: Number(isoDate.slice(8, 10)),
          status: a.status,
          workedHours: Number(a.workedHours),
          overtimeHours: Number(a.overtimeHours),
        };
      })}
      leaves={leaves.map((l) => ({
        id: l.id,
        employeeName: `${l.employee.firstName} ${l.employee.lastName}`,
        leaveType: l.leaveType,
        startDate: fmtDate(l.startDate),
        endDate: fmtDate(l.endDate),
        daysCount: Number(l.daysCount),
      }))}
      cashRegisters={cashRegisters}
      bankAccounts={bankAccounts}
    />
  );
}

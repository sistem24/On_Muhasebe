"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog, writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const scheduleSchema = z.object({
  workDays: z.array(z.string()).min(1, "En az bir çalışma günü seçiniz."),
  dailyHours: z.coerce.number().min(1).max(24),
  breakMinutes: z.coerce.number().int().min(0).max(240),
  overtimeMultiplier: z.coerce.number().min(1).max(5),
});

const holidaySchema = z.object({
  date: z.string().min(1, "Tarih zorunludur."),
  name: z.string().min(2, "Tatil adı en az 2 karakter olmalıdır."),
  isFullDay: z.boolean(),
});

export async function updateWorkScheduleAction(input: z.infer<typeof scheduleSchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz çalışma takvimi verisi." };
  }

  const d = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.workScheduleConfig.upsert({
      where: { tenantId: ctx.tenant.id },
      update: {
        workDays: d.workDays,
        dailyHours: d.dailyHours,
        breakMinutes: d.breakMinutes,
        overtimeMultiplier: d.overtimeMultiplier,
      },
      create: {
        tenantId: ctx.tenant.id,
        workDays: d.workDays,
        dailyHours: d.dailyHours,
        breakMinutes: d.breakMinutes,
        overtimeMultiplier: d.overtimeMultiplier,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "calendar",
      action: AuditAction.UPDATE,
      recordId: ctx.tenant.id,
      summary: `Çalışma takvimi güncellendi (${d.dailyHours} saat/gün, katsayı ${d.overtimeMultiplier}x)`,
    });
  });

  revalidatePath("/dashboard/calendar");
  return { ok: true as const };
}

export async function createHolidayAction(input: z.infer<typeof holidaySchema>) {
  const ctx = await requireTenantContext("hr:manage");
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz tatil verisi." };
  }

  const dateObj = new Date(parsed.data.date);
  dateObj.setUTCHours(0, 0, 0, 0);

  await prisma.$transaction(async (tx) => {
    const created = await tx.holiday.upsert({
      where: { tenantId_date: { tenantId: ctx.tenant.id, date: dateObj } },
      update: { name: parsed.data.name.trim(), isFullDay: parsed.data.isFullDay },
      create: {
        tenantId: ctx.tenant.id,
        date: dateObj,
        name: parsed.data.name.trim(),
        isFullDay: parsed.data.isFullDay,
      },
    });
    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "calendar",
      action: AuditAction.CREATE,
      recordId: created.id,
      summary: `Resmi tatil / özel gün eklendi: ${created.name} (${parsed.data.date})`,
    });
  });

  revalidatePath("/dashboard/calendar");
  return { ok: true as const };
}

export async function deleteHolidayAction(holidayId: string) {
  const ctx = await requireTenantContext("hr:manage");
  const holiday = await prisma.holiday.findFirst({ where: { id: holidayId, tenantId: ctx.tenant.id } });
  if (!holiday) return { ok: false as const, error: "Tatil kaydı bulunamadı." };
  await prisma.holiday.deleteMany({
    where: { id: holiday.id, tenantId: ctx.tenant.id },
  });
  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "calendar",
    action: AuditAction.DELETE,
    recordId: holiday.id,
    summary: `Tatil silindi: ${holiday.name} (${new Intl.DateTimeFormat("tr-TR").format(holiday.date)})`,
  });
  revalidatePath("/dashboard/calendar");
  return { ok: true as const };
}

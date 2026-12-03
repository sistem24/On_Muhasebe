import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { WorkCalendarWorkspace } from "./_components/work-calendar-workspace";

export const metadata: Metadata = {
  title: `Çalışma Takvimi & Tatiller | ${APP_CONFIG.name}`,
  description: "Haftalık çalışma günleri, mesai tarifeleri ve resmi tatil takvimi.",
  alternates: {
    canonical: "/dashboard/calendar",
  },
};

export default async function CalendarPage() {
  const ctx = await requireTenantContext("hr:manage");

  const tenantId = ctx.tenant.id;
  const [config, holidays] = await Promise.all([
    prisma.workScheduleConfig.findUnique({ where: { tenantId } }),
    prisma.holiday.findMany({ where: { tenantId }, orderBy: { date: "asc" } }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <WorkCalendarWorkspace
      dbReady
      schedule={{
        workDays: Array.isArray(config?.workDays) ? (config.workDays as string[]) : ["MON", "TUE", "WED", "THU", "FRI"],
        dailyHours: config ? Number(config.dailyHours) : 8,
        breakMinutes: config?.breakMinutes ?? 60,
        overtimeMultiplier: config ? Number(config.overtimeMultiplier) : 1.5,
      }}
      holidays={holidays.map((h) => ({
        id: h.id,
        date: fmtDate(h.date),
        name: h.name,
        isFullDay: h.isFullDay,
      }))}
    />
  );
}

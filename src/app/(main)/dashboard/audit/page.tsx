import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { APP_CONFIG } from "@/config/app-config";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { AUDIT_PAGE_SIZE, auditFilterSchema, turkeyDayEnd, turkeyDayStart } from "./_components/audit-data";
import { AuditFiltersForm } from "./_components/audit-filters";
import { type AuditRow, AuditTable } from "./_components/audit-table";

export const metadata: Metadata = {
  title: `Denetim Kaydı | ${APP_CONFIG.name}`,
  description: "Kullanıcı işlemleri ve güvenlik olaylarının değiştirilemez kaydı.",
  alternates: { canonical: "/dashboard/audit" },
};

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Europe/Istanbul",
});

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireTenantContext("settings:manage");
  const raw = await searchParams;
  const filters = auditFilterSchema.parse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])),
  );

  const where: Prisma.AuditLogWhereInput = {
    tenantId: ctx.tenant.id,
    ...(filters.modul ? { module: filters.modul } : {}),
    ...(filters.kullanici ? { userId: filters.kullanici } : {}),
    ...(filters.islem ? { action: filters.islem } : {}),
    ...(filters.baslangic || filters.bitis
      ? {
          createdAt: {
            ...(filters.baslangic ? { gte: turkeyDayStart(filters.baslangic) } : {}),
            ...(filters.bitis ? { lte: turkeyDayEnd(filters.bitis) } : {}),
          },
        }
      : {}),
  };

  const [total, moduleGroups, users] = await Promise.all([
    prisma.auditLog.count({ where: { ...where, tenantId: ctx.tenant.id } }),
    prisma.auditLog.groupBy({ by: ["module"], where: { tenantId: ctx.tenant.id }, orderBy: { module: "asc" } }),
    prisma.user.findMany({
      where: { tenantId: ctx.tenant.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const page = Math.min(filters.sayfa, pageCount);

  const logs = await prisma.auditLog.findMany({
    where: { ...where, tenantId: ctx.tenant.id },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
  });

  const rows: AuditRow[] = logs.map((log) => ({
    id: log.id,
    createdAt: dateTime.format(log.createdAt),
    actorName: log.user?.name ?? "Sistem",
    module: log.module,
    action: log.action,
    summary: log.summary,
  }));

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Denetim Kaydı"
        description="Kim, ne zaman, hangi kaydı oluşturdu, değiştirdi ya da sildi; oturum ve şifre olayları dâhil."
      />
      <AuditFiltersForm filters={filters} modules={moduleGroups.map((g) => g.module)} users={users} />
      <AuditTable rows={rows} total={total} page={page} pageCount={pageCount} filters={filters} />
    </div>
  );
}

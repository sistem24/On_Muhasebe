import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { type AuditLogRow, SettingsView } from "./_components/settings-view";

export const metadata: Metadata = {
  title: `Firma & Menü Yönetimi | ${APP_CONFIG.name}`,
  description: "Firma bilgileri, modül görünürlüğü ve sistem işlem geçmişi.",
};

export default async function SettingsPage() {
  const ctx = await requireTenantContext("settings:manage");

  const accounting = await prisma.tenant.findUnique({
    where: { id: ctx.tenant.id },
    select: { invoiceSeries: true, allowNegativeStock: true },
  });

  const logs = await prisma.auditLog.findMany({
    where: { tenantId: ctx.tenant.id },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const auditLogs: AuditLogRow[] = logs.map((item) => ({
    id: item.id,
    module: item.module,
    action: item.action,
    recordId: item.recordId,
    summary: item.summary,
    actorName: item.user?.name ?? "Sistem",
    createdAt: new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(item.createdAt),
  }));

  return (
    <SettingsView
      tenant={{
        ...ctx.tenant,
        invoiceSeries: accounting?.invoiceSeries ?? "FTR",
        allowNegativeStock: accounting?.allowNegativeStock ?? false,
      }}
      auditLogs={auditLogs}
    />
  );
}

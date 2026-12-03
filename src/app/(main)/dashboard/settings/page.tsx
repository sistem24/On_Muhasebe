import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { type AuditLogRow, SettingsView } from "./_components/settings-view";

export const metadata: Metadata = {
  title: `Firma & Menü Yönetimi | ${APP_CONFIG.name}`,
  description: "Firma bilgileri, modül görünürlüğü ve sistem işlem geçmişi.",
};

export default async function SettingsPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <SettingsView
        dbReady={false}
        tenant={{
          id: "preview-tenant",
          name: "Demo KOBİ A.Ş.",
          taxOffice: "Kadıköy V.D.",
          taxNumber: "1234567890",
          phone: "+90 (216) 555 00 00",
          email: "info@demokobi.com.tr",
          address: "İstanbul, Türkiye",
          baseCurrency: "TRY",
          hiddenModules: [],
        }}
        auditLogs={[
          {
            id: "preview-1",
            module: "tenant",
            action: "CREATE",
            recordId: "demo-kobi",
            summary: "Önizleme modu: Canlı veritabanı bağlandığında işlem kayıtları burada listelenir.",
            actorName: "Demo Yönetici",
            createdAt: "03.12.2026 15:00",
          },
        ]}
      />
    );
  }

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

  return <SettingsView dbReady tenant={ctx.tenant} auditLogs={auditLogs} />;
}

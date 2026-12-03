import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { AssetStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { AssetsWorkspace } from "./_components/assets-workspace";

export const metadata: Metadata = {
  title: `Şirket Varlıkları | ${APP_CONFIG.name}`,
  description: "Araç filo bakımı, 30 gün sigorta/kasko uyarıları ve demirbaş zimmet yönetimi.",
  alternates: { canonical: "/dashboard/assets" },
};

function getUpcomingAlerts(v: {
  trafficInsuranceDue: Date | null;
  kaskoDue: Date | null;
  inspectionDue: Date | null;
}): string[] {
  const alerts: string[] = [];
  const limit = Date.now() + 30 * 86400000;
  if (v.trafficInsuranceDue && v.trafficInsuranceDue.getTime() <= limit) alerts.push("Trafik Sigortası");
  if (v.kaskoDue && v.kaskoDue.getTime() <= limit) alerts.push("Kasko");
  if (v.inspectionDue && v.inspectionDue.getTime() <= limit) alerts.push("Muayene");
  return alerts;
}

export default async function AssetsPage() {
  const ctx = await requireTenantContext("asset:manage");

  const tenantId = ctx.tenant.id;
  const [vehicles, maintenances, assets, assignments, employees] = await Promise.all([
    prisma.vehicle.findMany({ where: { tenantId, isActive: true }, orderBy: { plate: "asc" } }),
    prisma.vehicleMaintenance.findMany({
      where: { tenantId },
      include: { vehicle: { select: { plate: true } } },
      orderBy: { maintenanceDate: "desc" },
      take: 30,
    }),
    prisma.asset.findMany({
      where: { tenantId },
      include: {
        assignments: {
          include: { employee: { select: { firstName: true, lastName: true } } },
          orderBy: { actionDate: "desc" },
          take: 1,
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.assetAssignment.findMany({
      where: { tenantId },
      include: {
        asset: { select: { code: true, name: true } },
        employee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { actionDate: "desc" },
      take: 40,
    }),
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { firstName: "asc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <AssetsWorkspace
      dbReady
      vehicles={vehicles.map((v) => ({
        id: v.id,
        plate: v.plate,
        brandModel: v.brandModel,
        currentKm: v.currentKm,
        trafficInsuranceDue: v.trafficInsuranceDue ? fmtDate(v.trafficInsuranceDue) : null,
        kaskoDue: v.kaskoDue ? fmtDate(v.kaskoDue) : null,
        inspectionDue: v.inspectionDue ? fmtDate(v.inspectionDue) : null,
        upcomingAlerts: getUpcomingAlerts(v),
      }))}
      maintenances={maintenances.map((m) => ({
        id: m.id,
        plate: m.vehicle.plate,
        maintenanceDate: fmtDate(m.maintenanceDate),
        kmAtService: m.kmAtService,
        cost: Number(m.cost),
        serviceProvider: m.serviceProvider,
        description: m.description,
      }))}
      assets={assets.map((a) => {
        const latest = a.assignments[0];
        const holder =
          a.status === AssetStatus.ASSIGNED && latest?.employee
            ? `${latest.employee.firstName} ${latest.employee.lastName}`
            : null;
        return {
          id: a.id,
          code: a.code,
          name: a.name,
          category: a.category,
          serialNumber: a.serialNumber,
          purchasePrice: Number(a.purchasePrice),
          status: a.status,
          currentHolder: holder,
        };
      })}
      assignmentLogs={assignments.map((al) => ({
        id: al.id,
        assetCode: al.asset.code,
        assetName: al.asset.name,
        action: al.action,
        employeeName: al.employee ? `${al.employee.firstName} ${al.employee.lastName}` : null,
        actionDate: fmtDate(al.actionDate),
        notes: al.notes,
      }))}
      employees={employees.map((e) => ({ id: e.id, fullName: `${e.firstName} ${e.lastName}` }))}
    />
  );
}

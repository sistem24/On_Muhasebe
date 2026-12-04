"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { type AssetAssignmentAction, AssetStatus, AuditAction } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const vehicleSchema = z.object({
  plate: z.string().min(4, "Plaka zorunludur."),
  brandModel: z.string().min(2, "Marka/model zorunludur."),
  year: z.coerce.number().int().min(1980).max(2035).optional(),
  currentKm: z.coerce.number().int().min(0),
  trafficInsuranceDue: z.string().optional(),
  kaskoDue: z.string().optional(),
  inspectionDue: z.string().optional(),
});

const maintenanceSchema = z.object({
  vehicleId: z.string().min(1),
  maintenanceDate: z.string().min(1),
  kmAtService: z.coerce.number().int().min(0),
  cost: z.coerce.number().min(0),
  serviceProvider: z.string().optional(),
  description: z.string().min(2, "Bakım açıklaması zorunludur."),
});

const assetSchema = z.object({
  code: z.string().min(2, "Demirbaş kodu zorunludur."),
  name: z.string().min(2, "Demirbaş adı zorunludur."),
  category: z.string().optional(),
  serialNumber: z.string().optional(),
  purchasePrice: z.coerce.number().min(0),
});

const assignmentSchema = z.object({
  assetId: z.string().min(1),
  action: z.enum(["ASSIGN", "TRANSFER", "RETURN", "SCRAP"]),
  employeeId: z.string().optional(),
  notes: z.string().min(2, "İşlem açıklaması zorunludur."),
});

export async function createVehicleAction(input: z.infer<typeof vehicleSchema>) {
  const ctx = await requireTenantContext("asset:manage");
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz araç verisi." };
  }

  const d = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.vehicle.create({
        data: {
          tenantId: ctx.tenant.id,
          plate: d.plate.trim().toUpperCase(),
          brandModel: d.brandModel.trim(),
          year: d.year ?? null,
          currentKm: d.currentKm,
          trafficInsuranceDue: d.trafficInsuranceDue ? new Date(d.trafficInsuranceDue) : null,
          kaskoDue: d.kaskoDue ? new Date(d.kaskoDue) : null,
          inspectionDue: d.inspectionDue ? new Date(d.inspectionDue) : null,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "assets",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Araç eklendi: ${created.plate} (${created.brandModel})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Araç kaydedilemedi." };
  }

  revalidatePath("/dashboard/assets");
  return { ok: true as const };
}

export async function recordVehicleMaintenanceAction(input: z.infer<typeof maintenanceSchema>) {
  const ctx = await requireTenantContext("asset:manage");
  const parsed = maintenanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz bakım verisi." };
  }

  const d = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findFirst({ where: { id: d.vehicleId, tenantId: ctx.tenant.id } });
      if (!vehicle) throw new Error("Araç bulunamadı.");

      const created = await tx.vehicleMaintenance.create({
        data: {
          tenantId: ctx.tenant.id,
          vehicleId: vehicle.id,
          maintenanceDate: new Date(d.maintenanceDate),
          kmAtService: d.kmAtService,
          cost: d.cost,
          serviceProvider: d.serviceProvider?.trim() || null,
          description: d.description.trim(),
        },
      });

      if (d.kmAtService > vehicle.currentKm) {
        await tx.vehicle.update({
          where: { id: vehicle.id, tenantId: ctx.tenant.id },
          data: { currentKm: d.kmAtService },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "assets",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `${vehicle.plate} bakım kaydı: ${d.description.trim()} (${d.cost} TRY)`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Bakım kaydı oluşturulamadı." };
  }

  revalidatePath("/dashboard/assets");
  return { ok: true as const };
}

export async function createAssetAction(input: z.infer<typeof assetSchema>) {
  const ctx = await requireTenantContext("asset:manage");
  const parsed = assetSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz demirbaş verisi." };
  }

  const d = parsed.data;
  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.asset.create({
        data: {
          tenantId: ctx.tenant.id,
          code: d.code.trim().toUpperCase(),
          name: d.name.trim(),
          category: d.category?.trim() || null,
          serialNumber: d.serialNumber?.trim() || null,
          purchasePrice: d.purchasePrice,
          status: AssetStatus.IN_STOCK,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "assets",
        action: AuditAction.CREATE,
        recordId: created.id,
        summary: `Demirbaş eklendi: ${created.code} - ${created.name}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Demirbaş kaydedilemedi." };
  }

  revalidatePath("/dashboard/assets");
  return { ok: true as const };
}

export async function executeAssetAssignmentAction(input: z.infer<typeof assignmentSchema>) {
  const ctx = await requireTenantContext("asset:manage");
  const parsed = assignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz zimmet verisi." };
  }

  const d = parsed.data;
  if ((d.action === "ASSIGN" || d.action === "TRANSFER") && !d.employeeId) {
    return { ok: false as const, error: "Zimmet veya devir için personel seçmelisiniz." };
  }

  const statusMap: Record<AssetAssignmentAction, AssetStatus> = {
    ASSIGN: AssetStatus.ASSIGNED,
    TRANSFER: AssetStatus.ASSIGNED,
    RETURN: AssetStatus.IN_STOCK,
    SCRAP: AssetStatus.SCRAPPED,
  };

  try {
    await prisma.$transaction(async (tx) => {
      const asset = await tx.asset.findFirst({ where: { id: d.assetId, tenantId: ctx.tenant.id } });
      if (!asset) throw new Error("Demirbaş bulunamadı.");
      if (d.employeeId) {
        const employee = await tx.employee.findFirst({
          where: { id: d.employeeId, tenantId: ctx.tenant.id },
          select: { id: true },
        });
        if (!employee) throw new Error("Personel bulunamadı.");
      }

      await tx.asset.update({
        where: { id: asset.id, tenantId: ctx.tenant.id },
        data: { status: statusMap[d.action as AssetAssignmentAction] },
      });

      const created = await tx.assetAssignment.create({
        data: {
          tenantId: ctx.tenant.id,
          assetId: asset.id,
          employeeId: d.action === "ASSIGN" || d.action === "TRANSFER" ? d.employeeId : null,
          action: d.action as AssetAssignmentAction,
          notes: d.notes.trim(),
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "assets",
        action: AuditAction.UPDATE,
        recordId: created.id,
        summary: `${asset.code} zimmet işlemi (${d.action}): ${d.notes.trim()}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Zimmet işlemi kaydedilemedi." };
  }

  revalidatePath("/dashboard/assets");
  return { ok: true as const };
}

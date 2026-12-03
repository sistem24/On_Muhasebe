"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const createRoleSchema = z.object({
  name: z.string().min(2, "Rol adı en az 2 karakter olmalıdır."),
  description: z.string().optional(),
  permissionCodes: z.array(z.string()).min(1, "En az bir yetki seçmelisiniz."),
});

export async function createRoleAction(input: z.infer<typeof createRoleSchema>) {
  const ctx = await requireTenantContext("settings:manage");
  const parsed = createRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz rol verisi." };
  }

  const permissions = await prisma.permission.findMany({
    where: { code: { in: parsed.data.permissionCodes } },
  });

  const role = await prisma.role.create({
    data: {
      tenantId: ctx.tenant.id,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      isSystem: false,
      permissions: {
        create: permissions.map((p) => ({ permissionId: p.id })),
      },
    },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "roles",
    action: AuditAction.CREATE,
    recordId: role.id,
    summary: `Yeni rol oluşturuldu: ${role.name}`,
  });

  revalidatePath("/dashboard/roles");
  return { ok: true as const };
}

export async function toggleRolePermissionAction(roleId: string, permissionCode: string, enabled: boolean) {
  const ctx = await requireTenantContext("settings:manage");

  const [role, permission] = await Promise.all([
    prisma.role.findFirst({ where: { id: roleId, tenantId: ctx.tenant.id } }),
    prisma.permission.findUnique({ where: { code: permissionCode } }),
  ]);

  if (!role || !permission) {
    return { ok: false as const, error: "Rol veya yetki bulunamadı." };
  }

  if (enabled) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
      update: {},
      create: { roleId: role.id, permissionId: permission.id },
    });
  } else {
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permissionId: permission.id },
    });
  }

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "roles",
    action: AuditAction.UPDATE,
    recordId: role.id,
    summary: `${role.name} rolü için '${permission.code}' yetkisi ${enabled ? "verildi" : "kaldırıldı"}`,
  });

  revalidatePath("/dashboard/roles");
  return { ok: true as const };
}

"use server";

import { revalidatePath } from "next/cache";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

export async function updateUserRoleAction(targetUserId: string, roleId: string) {
  const ctx = await requireTenantContext("settings:manage");

  const [targetUser, role] = await Promise.all([
    prisma.user.findFirst({ where: { id: targetUserId, tenantId: ctx.tenant.id } }),
    prisma.role.findFirst({ where: { id: roleId, tenantId: ctx.tenant.id } }),
  ]);

  if (!targetUser || !role) {
    return { ok: false as const, error: "Kullanıcı veya rol bulunamadı." };
  }

  await prisma.user.update({
    where: { id: targetUser.id },
    data: { roleId: role.id },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "users",
    action: AuditAction.UPDATE,
    recordId: targetUser.id,
    summary: `${targetUser.name} kullanıcısının rolü '${role.name}' olarak güncellendi`,
  });

  revalidatePath("/dashboard/users");
  return { ok: true as const };
}

export async function toggleUserStatusAction(targetUserId: string, isActive: boolean) {
  const ctx = await requireTenantContext("settings:manage");

  if (targetUserId === ctx.user.id && !isActive) {
    return { ok: false as const, error: "Kendi aktif oturumunuzu pasifleştiremezsiniz." };
  }

  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId: ctx.tenant.id },
  });

  if (!targetUser) {
    return { ok: false as const, error: "Kullanıcı bulunamadı." };
  }

  await prisma.user.update({
    where: { id: targetUser.id },
    data: { isActive },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "users",
    action: AuditAction.UPDATE,
    recordId: targetUser.id,
    summary: `${targetUser.name} hesabı ${isActive ? "aktifleştirildi" : "pasifleştirildi"}`,
  });

  revalidatePath("/dashboard/users");
  return { ok: true as const };
}

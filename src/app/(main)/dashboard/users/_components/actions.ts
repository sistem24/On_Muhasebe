"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { prisma, prismaUnscoped } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır.").max(120),
  email: z.email("Geçerli bir e-posta adresi giriniz.").transform((v) => v.trim().toLowerCase()),
  roleId: z.string().min(1, "Rol seçiniz."),
});

export type InviteUserInput = z.input<typeof inviteSchema>;

/**
 * Firmaya yeni kullanıcı davet eder: kullanıcı kaydı firmaya ve role bağlı oluşturulur, ardından
 * Better Auth şifre belirleme bağlantısı (davet metniyle) e-postayla gönderilir.
 */
export async function inviteUserAction(input: InviteUserInput) {
  const ctx = await requireTenantContext("settings:manage");
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz davet bilgisi." };
  }
  const data = parsed.data;

  const role = await prisma.role.findFirst({ where: { id: data.roleId, tenantId: ctx.tenant.id } });
  if (!role) {
    return { ok: false as const, error: "Rol bulunamadı." };
  }

  // tenant-scope-scan: ok — e-posta tüm sistemde benzersizdir; başka firmadaki kaydın varlığı da kontrol edilir.
  const existing = await prisma.user.findUnique({ where: { email: data.email }, select: { tenantId: true } });
  if (existing) {
    return {
      ok: false as const,
      error:
        existing.tenantId === ctx.tenant.id
          ? "Bu e-posta adresi firmanızda zaten kayıtlı."
          : "Bu e-posta adresi başka bir hesapta kullanılıyor.",
    };
  }

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      // Şifre yalnızca e-postadaki bağlantıyla belirlenebildiği için adres sahipliği bu adımda kanıtlanır.
      emailVerified: true,
      tenantId: ctx.tenant.id,
      roleId: role.id,
    },
  });

  await auth.api.requestPasswordReset({
    body: { email: data.email, redirectTo: "/auth/v2/reset-password?davet=1" },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "users",
    action: AuditAction.CREATE,
    recordId: user.id,
    summary: `${data.name} (${data.email}) '${role.name}' rolüyle davet edildi`,
  });

  revalidatePath("/dashboard/users");
  return { ok: true as const };
}

/** Şifresini henüz belirlememiş kullanıcıya davet bağlantısını yeniden gönderir. */
export async function resendInviteAction(targetUserId: string) {
  const ctx = await requireTenantContext("settings:manage");
  const target = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId: ctx.tenant.id },
    select: { id: true, email: true, name: true, _count: { select: { accounts: true } } },
  });
  if (!target) {
    return { ok: false as const, error: "Kullanıcı bulunamadı." };
  }
  if (target._count.accounts > 0) {
    return { ok: false as const, error: "Bu kullanıcı şifresini zaten belirlemiş." };
  }

  await auth.api.requestPasswordReset({
    body: { email: target.email, redirectTo: "/auth/v2/reset-password?davet=1" },
  });
  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "users",
    action: AuditAction.UPDATE,
    recordId: target.id,
    summary: `Davet yeniden gönderildi: ${target.email}`,
  });
  return { ok: true as const };
}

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
    where: { id: targetUser.id, tenantId: ctx.tenant.id },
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
    where: { id: targetUser.id, tenantId: ctx.tenant.id },
    data: { isActive },
  });
  if (!isActive) {
    // Pasifleştirilen kullanıcının açık oturumları hemen sonlanır.
    await prismaUnscoped.session.deleteMany({ where: { userId: targetUser.id } });
  }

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

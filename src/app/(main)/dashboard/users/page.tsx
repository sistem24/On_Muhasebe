import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { type TenantUserRow, TenantUsersView } from "./_components/tenant-users-view";

export const metadata: Metadata = {
  title: `Kullanıcı Yönetimi | ${APP_CONFIG.name}`,
  description: "Firma kullanıcıları ve rol atamaları.",
  alternates: {
    canonical: "/dashboard/users",
  },
};

export default async function UsersPage() {
  const ctx = await requireTenantContext("settings:manage");

  const [dbUsers, dbRoles] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: ctx.tenant.id },
      include: { role: { select: { name: true } }, _count: { select: { accounts: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.role.findMany({
      where: { tenantId: ctx.tenant.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const rows: TenantUserRow[] = dbUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    roleId: u.roleId,
    roleName: u.role?.name ?? "Atanmamış",
    isActive: u.isActive,
    pendingInvite: u._count.accounts === 0,
    createdAt: new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(u.createdAt),
  }));

  return <TenantUsersView users={rows} roles={dbRoles} currentUserId={ctx.user.id} />;
}

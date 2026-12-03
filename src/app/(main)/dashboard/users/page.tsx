import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { type RoleOption, type TenantUserRow, TenantUsersView } from "./_components/tenant-users-view";

export const metadata: Metadata = {
  title: `Kullanıcı Yönetimi | ${APP_CONFIG.name}`,
  description: "Firma kullanıcıları ve rol atamaları.",
  alternates: {
    canonical: "/dashboard/users",
  },
};

export default async function UsersPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant || !ctx.user) {
    const previewUsers: TenantUserRow[] = [
      {
        id: "preview-user",
        name: "Demo Yönetici",
        email: "info@demokobi.com.tr",
        roleId: "preview-admin",
        roleName: "Firma Yöneticisi",
        isActive: true,
        createdAt: "03.12.2026",
      },
    ];
    const previewRoles: RoleOption[] = [
      { id: "preview-admin", name: "Firma Yöneticisi" },
      { id: "preview-accountant", name: "Ön Muhasebe Uzmanı" },
    ];
    return <TenantUsersView users={previewUsers} roles={previewRoles} currentUserId="preview-user" dbReady={false} />;
  }

  const [dbUsers, dbRoles] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: ctx.tenant.id },
      include: { role: { select: { name: true } } },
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
    createdAt: new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(u.createdAt),
  }));

  return <TenantUsersView users={rows} roles={dbRoles} currentUserId={ctx.user.id} dbReady />;
}

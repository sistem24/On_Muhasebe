import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { RbacManager, type TenantRoleRow } from "./_components/rbac-manager";

export const metadata: Metadata = {
  title: `Roller & Yetkiler | ${APP_CONFIG.name}`,
  description: "Çoklu kiracılı rol ve modül bazlı yetki yönetimi.",
  alternates: {
    canonical: "/dashboard/roles",
  },
};

export default async function RolesPage() {
  const ctx = await requireTenantContext("settings:manage");

  const dbRoles = await prisma.role.findMany({
    where: { tenantId: ctx.tenant.id },
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { users: true } },
    },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });

  const rows: TenantRoleRow[] = dbRoles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    userCount: role._count.users,
    permissionCodes: role.permissions.map((rp) => rp.permission.code),
  }));

  return <RbacManager roles={rows} dbReady />;
}

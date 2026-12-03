import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, type PermissionCode } from "@/lib/rbac";

export interface TenantInfo {
  id: string;
  name: string;
  slug: string;
  taxOffice: string | null;
  taxNumber: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  baseCurrency: string;
  hiddenModules: string[];
  defaultTheme: string;
}

export interface SessionUserInfo {
  id: string;
  name: string;
  email: string;
  image: string | null;
  roleName: string;
}

export interface TenantSessionContext {
  authenticated: boolean;
  dbReady: boolean;
  user: SessionUserInfo | null;
  tenant: TenantInfo | null;
  permissions: string[];
}

export async function getSessionContext(): Promise<TenantSessionContext> {
  try {
    const requestHeaders = await headers();
    const session = await auth.api.getSession({ headers: requestHeaders });

    if (!session?.user) {
      return {
        authenticated: false,
        dbReady: true,
        user: null,
        tenant: null,
        permissions: [],
      };
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        tenant: {
          include: {
            uiConfig: true,
          },
        },
        role: {
          include: {
            permissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });

    if (!dbUser?.isActive) {
      return {
        authenticated: false,
        dbReady: true,
        user: null,
        tenant: null,
        permissions: [],
      };
    }

    const permissions = dbUser.role?.permissions.map((rp) => rp.permission.code) ?? [];

    return {
      authenticated: true,
      dbReady: true,
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        image: dbUser.image,
        roleName: dbUser.role?.name ?? "Kullanıcı",
      },
      tenant: dbUser.tenant
        ? {
            id: dbUser.tenant.id,
            name: dbUser.tenant.name,
            slug: dbUser.tenant.slug,
            taxOffice: dbUser.tenant.taxOffice,
            taxNumber: dbUser.tenant.taxNumber,
            phone: dbUser.tenant.phone,
            email: dbUser.tenant.email,
            address: dbUser.tenant.address,
            baseCurrency: dbUser.tenant.baseCurrency,
            hiddenModules: dbUser.tenant.uiConfig?.hiddenModules ?? [],
            defaultTheme: dbUser.tenant.uiConfig?.defaultTheme ?? "BST_FUSION",
          }
        : null,
      permissions,
    };
  } catch {
    return {
      authenticated: false,
      dbReady: false,
      user: null,
      tenant: null,
      permissions: [],
    };
  }
}

export async function requireTenantContext(requiredPermission?: PermissionCode): Promise<{
  user: SessionUserInfo;
  tenant: TenantInfo;
  permissions: string[];
}> {
  const ctx = await getSessionContext();

  if (!ctx.dbReady) {
    throw new Error("Veritabanı bağlantısı kurulamadı.");
  }

  if (!ctx.authenticated || !ctx.user) {
    redirect("/auth/v2/login");
  }

  if (!ctx.tenant) {
    redirect("/auth/v2/register");
  }

  if (requiredPermission && !hasPermission(ctx.permissions, requiredPermission)) {
    redirect("/unauthorized");
  }

  return {
    user: ctx.user,
    tenant: ctx.tenant,
    permissions: ctx.permissions,
  };
}

import { AuditAction, ThemePreset } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { PERMISSION_CATALOG } from "@/lib/rbac";

function slugifyCompany(name: string): string {
  const trMap: Record<string, string> = {
    ç: "c",
    ğ: "g",
    ı: "i",
    ö: "o",
    ş: "s",
    ü: "u",
  };

  const base = name
    .toLowerCase()
    .replace(/[çğıöşü]/g, (ch) => trMap[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

  return `${base || "firma"}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ProvisionTenantInput {
  userId: string;
  companyName: string;
  taxNumber?: string;
  phone?: string;
  address?: string;
}

export async function provisionTenantForUser(input: ProvisionTenantInput) {
  return prisma.$transaction(async (tx) => {
    for (const perm of PERMISSION_CATALOG) {
      await tx.permission.upsert({
        where: { code: perm.code },
        update: { module: perm.module, description: perm.description },
        create: perm,
      });
    }

    const tenant = await tx.tenant.create({
      data: {
        name: input.companyName.trim(),
        slug: slugifyCompany(input.companyName),
        taxNumber: input.taxNumber?.trim() || null,
        phone: input.phone?.trim() || null,
        address: input.address?.trim() || null,
        baseCurrency: "TRY",
      },
    });

    await tx.tenantUiConfig.create({
      data: {
        tenantId: tenant.id,
        defaultTheme: ThemePreset.BST_FUSION,
        hiddenModules: [],
      },
    });

    const adminRole = await tx.role.create({
      data: {
        tenantId: tenant.id,
        name: "Firma Yöneticisi",
        description: "Tüm modüllere tam erişim",
        isSystem: true,
      },
    });

    const permissions = await tx.permission.findMany();
    if (permissions.length > 0) {
      await tx.rolePermission.createMany({
        data: permissions.map((p) => ({
          roleId: adminRole.id,
          permissionId: p.id,
        })),
      });
    }

    await tx.user.update({
      where: { id: input.userId },
      data: {
        tenantId: tenant.id,
        roleId: adminRole.id,
      },
    });

    await tx.cashRegister.create({
      data: {
        tenantId: tenant.id,
        name: "Merkez TL Kasası",
        currency: "TRY",
        openingBalance: 0,
        balance: 0,
      },
    });

    await tx.workScheduleConfig.create({
      data: {
        tenantId: tenant.id,
        workDays: ["MON", "TUE", "WED", "THU", "FRI"],
        dailyHours: 8,
        breakMinutes: 60,
        overtimeMultiplier: 1.5,
      },
    });

    for (const name of ["Kira", "İletişim & İnternet", "Ulaşım & Yakıt", "Genel Ofis"]) {
      await tx.expenseCategory.create({
        data: { tenantId: tenant.id, name },
      });
    }

    await writeAuditLogTx(tx, {
      tenantId: tenant.id,
      userId: input.userId,
      module: "tenant",
      action: AuditAction.CREATE,
      recordId: tenant.id,
      summary: `Yeni firma kurulumu tamamlandı: ${tenant.name}`,
    });

    return tenant;
  });
}

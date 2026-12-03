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
  taxOffice?: string;
  taxNumber?: string;
  phone?: string;
  email?: string;
  address?: string;
  baseCurrency?: string;
}

export class TenantAlreadyProvisionedError extends Error {
  constructor() {
    super("Kullanıcı zaten bir firmaya bağlı.");
    this.name = "TenantAlreadyProvisionedError";
  }
}

/** Yeni firmada yönetici dışında hazır gelen roller (davet edilen kullanıcılara atanmak üzere). */
const DEFAULT_ROLES: { name: string; description: string; permissions: string[] }[] = [
  {
    name: "Muhasebe Personeli",
    description: "Cari, stok, fatura, kasa/banka ve raporlar",
    permissions: [
      "dashboard:read",
      "counterparty:manage",
      "product:manage",
      "invoice:manage",
      "finance:manage",
      "report:read",
    ],
  },
  {
    name: "Görüntüleyici",
    description: "Yalnızca panel ve raporları görüntüler",
    permissions: ["dashboard:read", "report:read"],
  },
];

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
        taxOffice: input.taxOffice?.trim() || null,
        taxNumber: input.taxNumber?.trim() || null,
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        address: input.address?.trim() || null,
        baseCurrency: input.baseCurrency ?? "TRY",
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

    for (const role of DEFAULT_ROLES) {
      const created = await tx.role.create({
        data: { tenantId: tenant.id, name: role.name, description: role.description, isSystem: true },
      });
      const rolePermissions = permissions.filter((p) => role.permissions.includes(p.code));
      await tx.rolePermission.createMany({
        data: rolePermissions.map((p) => ({ roleId: created.id, permissionId: p.id })),
      });
    }

    // Koşullu bağlama: aynı kullanıcı için eşzamanlı iki istek iki firma oluşturamaz.
    const linked = await tx.user.updateMany({
      where: { id: input.userId, tenantId: null }, // tenant-scope-scan: ok — firmasız kullanıcıyı ilk kez bağlar
      data: {
        tenantId: tenant.id,
        roleId: adminRole.id,
      },
    });
    if (linked.count !== 1) {
      throw new TenantAlreadyProvisionedError();
    }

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

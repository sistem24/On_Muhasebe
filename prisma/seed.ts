import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient, ThemePreset } from "../src/generated/prisma/client";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL ?? "",
});

const prisma = new PrismaClient({ adapter });

const SYSTEM_PERMISSIONS = [
  { code: "dashboard:read", module: "dashboard", description: "Kontrol ve patron panellerini görüntüleme" },
  { code: "counterparty:manage", module: "counterparty", description: "Cari hesap ve mutabakat yönetimi" },
  { code: "product:manage", module: "product", description: "Stok, hizmet ve fiyat geçmişi yönetimi" },
  { code: "invoice:manage", module: "invoice", description: "Fatura, teklif, sipariş ve irsaliye yönetimi" },
  { code: "finance:manage", module: "finance", description: "Kasa, banka, çek ve gider yönetimi" },
  { code: "production:manage", module: "production", description: "Üretim reçetesi ve MRP yönetimi" },
  { code: "hr:manage", module: "hr", description: "Personel, puantaj, izin ve bordro yönetimi" },
  { code: "asset:manage", module: "asset", description: "Araç filo ve demirbaş zimmet yönetimi" },
  { code: "report:read", module: "report", description: "Finansal raporlar ve AI işletme analizi" },
  { code: "settings:manage", module: "settings", description: "Firma, rol, yetki ve tema ayarları" },
] as const;

/** Sistem verisi: her ortamda (production dâhil) güvenle tekrar çalıştırılabilir. */
async function seedSystemData() {
  for (const perm of SYSTEM_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }
  console.log(`✅ ${SYSTEM_PERMISSIONS.length} sistem izni güncellendi.`);
}

/** Demo firma: yalnızca geliştirme ortamında ya da SEED_DEMO=true verildiğinde oluşturulur. */
async function seedDemoTenant() {
  const tenant = await prisma.tenant.upsert({
    where: { slug: "demo-kobi" },
    update: {},
    create: {
      name: "Demo KOBİ A.Ş.",
      slug: "demo-kobi",
      taxOffice: "Kadıköy V.D.",
      taxNumber: "1234567890",
      phone: "+90 (216) 555 00 00",
      email: "info@demokobi.com.tr",
      address: "İstanbul, Türkiye",
      baseCurrency: "TRY",
    },
  });

  await prisma.tenantUiConfig.upsert({
    where: { tenantId: tenant.id },
    update: {},
    create: {
      tenantId: tenant.id,
      defaultTheme: ThemePreset.BST_FUSION,
      hiddenModules: [],
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Firma Yöneticisi" } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: "Firma Yöneticisi",
      description: "Tüm modüllere tam erişim",
      isSystem: true,
    },
  });

  const allPermissions = await prisma.permission.findMany();
  for (const permission of allPermissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: permission.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: permission.id },
    });
  }

  const existingCash = await prisma.cashRegister.findFirst({ where: { tenantId: tenant.id } });
  if (!existingCash) {
    await prisma.cashRegister.create({
      data: {
        tenantId: tenant.id,
        name: "Merkez TL Kasası",
        currency: "TRY",
        openingBalance: 25000,
        balance: 25000,
      },
    });
  }

  const existingBank = await prisma.bankAccount.findFirst({ where: { tenantId: tenant.id } });
  if (!existingBank) {
    await prisma.bankAccount.create({
      data: {
        tenantId: tenant.id,
        bankName: "Örnek İş Bankası",
        branch: "Kadıköy Şubesi",
        currency: "TRY",
        openingBalance: 150000,
        balance: 150000,
      },
    });
  }

  await prisma.workScheduleConfig.upsert({
    where: { tenantId: tenant.id },
    update: {},
    create: {
      tenantId: tenant.id,
      workDays: ["MON", "TUE", "WED", "THU", "FRI"],
      dailyHours: 8,
      breakMinutes: 60,
      overtimeMultiplier: 1.5,
    },
  });

  for (const name of ["Kira", "İletişim & İnternet", "Ulaşım & Yakıt", "Elektrik & Su", "Genel Ofis"]) {
    await prisma.expenseCategory.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name } },
      update: {},
      create: { tenantId: tenant.id, name },
    });
  }

  console.log("✅ Demo firma hazır:", tenant.name);
}

async function main() {
  await seedSystemData();

  const shouldSeedDemo = process.env.SEED_DEMO === "true" || process.env.NODE_ENV !== "production";
  if (shouldSeedDemo) {
    await seedDemoTenant();
  }
}

async function run() {
  try {
    await main();
  } catch (error) {
    console.error("❌ Seed error:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void run();

import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";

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

  // Örnek cari ve stok kartları (yalnız geliştirme; kod üzerinden idempotent).
  const demoCounterparties = [
    { code: "C-001", name: "Anadolu Makine Ltd. Şti.", type: "CUSTOMER", currency: "TRY", taxNumber: "1111111111" },
    { code: "C-002", name: "Euro Trade GmbH", type: "CUSTOMER", currency: "EUR", taxNumber: null },
    { code: "S-001", name: "Marmara Hammadde A.Ş.", type: "SUPPLIER", currency: "TRY", taxNumber: "2222222222" },
  ] as const;
  for (const c of demoCounterparties) {
    await prisma.counterparty.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: c.code } },
      update: {},
      create: { tenantId: tenant.id, ...c },
    });
  }
  const demoProducts = [
    {
      code: "STK-001",
      name: "Endüstriyel Pompa X200",
      kind: "COMMERCIAL_GOOD",
      unit: "Adet",
      purchasePrice: 4200,
      salePrice: 6500,
      stockQuantity: 12,
      criticalLevel: 5,
    },
    {
      code: "STK-002",
      name: 'Paslanmaz Boru 2"',
      kind: "COMMERCIAL_GOOD",
      unit: "Metre",
      purchasePrice: 180,
      salePrice: 260,
      stockQuantity: 240,
      criticalLevel: 50,
    },
    {
      code: "HZM-001",
      name: "Montaj ve Devreye Alma",
      kind: "SERVICE",
      unit: "Saat",
      purchasePrice: 0,
      salePrice: 1500,
      stockQuantity: 0,
      criticalLevel: 0,
    },
  ] as const;
  for (const p of demoProducts) {
    await prisma.product.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: p.code } },
      update: {},
      create: { tenantId: tenant.id, vatRate: 20, ...p },
    });
  }

  // Yalnızca geliştirme: demo firma yöneticisi (görsel kontrol ve uçtan uca testler için).
  // Production'da seedDemoTenant hiç çalışmaz; bu değerler gerçek bir hesaba ait değildir.
  const demoEmail = process.env.SEED_DEMO_EMAIL ?? "demo@onmuhasebe.test";
  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? "Demo12345!";
  const demoUser = await prisma.user.upsert({
    where: { email: demoEmail },
    update: { tenantId: tenant.id, roleId: adminRole.id, isActive: true },
    create: {
      name: "Demo Yönetici",
      email: demoEmail,
      emailVerified: true,
      tenantId: tenant.id,
      roleId: adminRole.id,
    },
  });
  const credential = await prisma.account.findFirst({ where: { userId: demoUser.id, providerId: "credential" } });
  if (!credential) {
    await prisma.account.create({
      data: {
        userId: demoUser.id,
        accountId: demoUser.id,
        providerId: "credential",
        password: await hashPassword(demoPassword),
      },
    });
  }

  console.log("✅ Demo firma hazır:", tenant.name, "— yönetici:", demoEmail);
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

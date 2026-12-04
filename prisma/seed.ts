import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";

import {
  type BankAccount,
  type CashRegister,
  type Counterparty,
  type Employee,
  type ExpenseCategory,
  PrismaClient,
  type Product,
  ThemePreset,
} from "../src/generated/prisma/client";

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
  // ── Tenant & UI Config ──────────────────────────────────────────────────────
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

  // ── Roller ve yetkilendirmeler ──────────────────────────────────────────────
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

  const muhasebeci = await prisma.role.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Muhasebeci" } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: "Muhasebeci",
      description: "Finans ve fatura modüllerine erişim",
      isSystem: false,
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
  const muhasecbPerms = allPermissions.filter((p) =>
    ["dashboard:read", "invoice:manage", "finance:manage", "report:read"].includes(p.code),
  );
  for (const permission of muhasecbPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: muhasebeci.id, permissionId: permission.id } },
      update: {},
      create: { roleId: muhasebeci.id, permissionId: permission.id },
    });
  }

  // ── Kasa & Banka ───────────────────────────────────────────────────────────
  let cashTRY: CashRegister;
  const existingCash = await prisma.cashRegister.findFirst({
    where: { tenantId: tenant.id, name: "Merkez TL Kasası" },
  });
  if (!existingCash) {
    cashTRY = await prisma.cashRegister.create({
      data: { tenantId: tenant.id, name: "Merkez TL Kasası", currency: "TRY", openingBalance: 25000, balance: 25000 },
    });
  } else {
    cashTRY = existingCash;
  }

  let bankTRY: BankAccount;
  const existingBank = await prisma.bankAccount.findFirst({
    where: { tenantId: tenant.id, bankName: "Örnek İş Bankası" },
  });
  if (!existingBank) {
    bankTRY = await prisma.bankAccount.create({
      data: {
        tenantId: tenant.id,
        bankName: "Örnek İş Bankası",
        branch: "Kadıköy Şubesi",
        accountNumber: "1234-5678901",
        iban: "TR330006100519786457841326",
        currency: "TRY",
        openingBalance: 150000,
        balance: 150000,
      },
    });
  } else {
    bankTRY = existingBank;
  }

  const existingBankEUR = await prisma.bankAccount.findFirst({ where: { tenantId: tenant.id, currency: "EUR" } });
  if (!existingBankEUR) {
    await prisma.bankAccount.create({
      data: {
        tenantId: tenant.id,
        bankName: "Örnek Garanti Bankası",
        branch: "Merkez Şubesi",
        currency: "EUR",
        openingBalance: 8500,
        balance: 8500,
      },
    });
  }

  // ── Çalışma Takvimi ────────────────────────────────────────────────────────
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

  // ── Resmi Tatiller (2026) ───────────────────────────────────────────────────
  const holidays2026 = [
    { date: new Date("2026-01-01"), name: "Yılbaşı" },
    { date: new Date("2026-04-23"), name: "Ulusal Egemenlik ve Çocuk Bayramı" },
    { date: new Date("2026-05-01"), name: "Emek ve Dayanışma Günü" },
    { date: new Date("2026-05-19"), name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı" },
    { date: new Date("2026-07-15"), name: "Demokrasi ve Millî Birlik Günü" },
    { date: new Date("2026-08-30"), name: "Zafer Bayramı" },
    { date: new Date("2026-10-29"), name: "Cumhuriyet Bayramı" },
  ];
  for (const h of holidays2026) {
    await prisma.holiday.upsert({
      where: { tenantId_date: { tenantId: tenant.id, date: h.date } },
      update: {},
      create: { tenantId: tenant.id, ...h },
    });
  }

  // ── Gider Kategorileri ─────────────────────────────────────────────────────
  const expCatNames = [
    "Kira",
    "İletişim & İnternet",
    "Ulaşım & Yakıt",
    "Elektrik & Su",
    "Genel Ofis",
    "Bakım & Onarım",
    "Pazarlama & Reklam",
    "Sigorta",
  ];
  const expCatMap: Record<string, ExpenseCategory> = {};
  for (const name of expCatNames) {
    const cat = await prisma.expenseCategory.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name } },
      update: {},
      create: { tenantId: tenant.id, name },
    });
    expCatMap[name] = cat;
  }

  // ── Cariler ────────────────────────────────────────────────────────────────
  const demoCounterparties = [
    {
      code: "C-001",
      name: "Anadolu Makine Ltd. Şti.",
      type: "CUSTOMER" as const,
      currency: "TRY",
      taxNumber: "1111111111",
      taxOffice: "Ankara V.D.",
      email: "info@anadolumakine.com.tr",
      phone: "+90 312 444 55 66",
    },
    {
      code: "C-002",
      name: "Euro Trade GmbH",
      type: "CUSTOMER" as const,
      currency: "EUR",
      taxNumber: null,
      email: "contact@eurotrade.de",
    },
    {
      code: "C-003",
      name: "Mavi Teknoloji A.Ş.",
      type: "CUSTOMER" as const,
      currency: "TRY",
      taxNumber: "3333333333",
      taxOffice: "İzmir V.D.",
      email: "satis@maviteknoloji.com",
      phone: "+90 232 333 44 55",
    },
    {
      code: "C-004",
      name: "Bozkurt İnşaat Ltd.",
      type: "CUSTOMER" as const,
      currency: "TRY",
      taxNumber: "4444444444",
      taxOffice: "Bursa V.D.",
      phone: "+90 224 555 66 77",
    },
    {
      code: "S-001",
      name: "Marmara Hammadde A.Ş.",
      type: "SUPPLIER" as const,
      currency: "TRY",
      taxNumber: "2222222222",
      taxOffice: "İstanbul V.D.",
      email: "siparis@marmarahammadde.com.tr",
      phone: "+90 216 777 88 99",
    },
    {
      code: "S-002",
      name: "Teknik Lojistik Kargo",
      type: "SUPPLIER" as const,
      currency: "TRY",
      taxNumber: "5555555555",
      taxOffice: "Kocaeli V.D.",
      phone: "+90 262 444 55 66",
    },
    {
      code: "CS-001",
      name: "Global Endüstri Grup",
      type: "BOTH" as const,
      currency: "TRY",
      taxNumber: "6666666666",
      taxOffice: "İstanbul V.D.",
      email: "info@globalendustri.com.tr",
    },
  ] as const;

  const cpMap: Record<string, Counterparty> = {};
  for (const c of demoCounterparties) {
    const cp = await prisma.counterparty.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: c.code } },
      update: {},
      create: { tenantId: tenant.id, ...c },
    });
    cpMap[c.code] = cp;
  }

  // ── Ürünler & Hizmetler ────────────────────────────────────────────────────
  const demoProducts = [
    {
      code: "STK-001",
      name: "Endüstriyel Pompa X200",
      kind: "COMMERCIAL_GOOD" as const,
      unit: "Adet",
      purchasePrice: 4200,
      salePrice: 6500,
      stockQuantity: 12,
      criticalLevel: 5,
    },
    {
      code: "STK-002",
      name: 'Paslanmaz Boru 2"',
      kind: "COMMERCIAL_GOOD" as const,
      unit: "Metre",
      purchasePrice: 180,
      salePrice: 260,
      stockQuantity: 240,
      criticalLevel: 50,
    },
    {
      code: "STK-003",
      name: "Redüktör Dişlisi R45",
      kind: "RAW_MATERIAL" as const,
      unit: "Adet",
      purchasePrice: 850,
      salePrice: 1200,
      stockQuantity: 85,
      criticalLevel: 20,
    },
    {
      code: "STK-004",
      name: "Elektrik Panosu 3F",
      kind: "COMMERCIAL_GOOD" as const,
      unit: "Adet",
      purchasePrice: 7800,
      salePrice: 11500,
      stockQuantity: 6,
      criticalLevel: 2,
    },
    {
      code: "STK-005",
      name: "Hidrolik Hortum 10m",
      kind: "COMMERCIAL_GOOD" as const,
      unit: "Rulo",
      purchasePrice: 320,
      salePrice: 480,
      stockQuantity: 55,
      criticalLevel: 15,
    },
    {
      code: "MMD-001",
      name: "Alüminyum Profil 6063",
      kind: "RAW_MATERIAL" as const,
      unit: "Kg",
      purchasePrice: 95,
      salePrice: 0,
      stockQuantity: 500,
      criticalLevel: 100,
    },
    {
      code: "HZM-001",
      name: "Montaj ve Devreye Alma",
      kind: "SERVICE" as const,
      unit: "Saat",
      purchasePrice: 0,
      salePrice: 1500,
      stockQuantity: 0,
      criticalLevel: 0,
    },
    {
      code: "HZM-002",
      name: "Teknik Servis & Bakım",
      kind: "SERVICE" as const,
      unit: "Gün",
      purchasePrice: 0,
      salePrice: 4500,
      stockQuantity: 0,
      criticalLevel: 0,
    },
    {
      code: "HZM-003",
      name: "Proje Danışmanlığı",
      kind: "SERVICE" as const,
      unit: "Saat",
      purchasePrice: 0,
      salePrice: 2200,
      stockQuantity: 0,
      criticalLevel: 0,
    },
  ] as const;

  const prodMap: Record<string, Product> = {};
  for (const p of demoProducts) {
    const prod = await prisma.product.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: p.code } },
      update: {},
      create: { tenantId: tenant.id, vatRate: 20, ...p },
    });
    prodMap[p.code] = prod;
  }

  // ── Personel ───────────────────────────────────────────────────────────────
  const demoEmployees = [
    {
      firstName: "Ahmet",
      lastName: "Yılmaz",
      title: "Genel Müdür",
      email: "a.yilmaz@demokobi.com.tr",
      phone: "+90 532 111 22 33",
      hireDate: new Date("2019-03-01"),
      netSalary: 65000,
      leaveBalanceDays: 14,
    },
    {
      firstName: "Fatma",
      lastName: "Kaya",
      title: "Muhasebe Müdürü",
      email: "f.kaya@demokobi.com.tr",
      phone: "+90 533 222 33 44",
      hireDate: new Date("2020-06-15"),
      netSalary: 48000,
      leaveBalanceDays: 10,
    },
    {
      firstName: "Mehmet",
      lastName: "Demir",
      title: "Satış Müdürü",
      email: "m.demir@demokobi.com.tr",
      phone: "+90 534 333 44 55",
      hireDate: new Date("2021-01-10"),
      netSalary: 42000,
      leaveBalanceDays: 8,
    },
    {
      firstName: "Ayşe",
      lastName: "Çelik",
      title: "Teknik Uzman",
      email: "a.celik@demokobi.com.tr",
      phone: "+90 535 444 55 66",
      hireDate: new Date("2021-09-01"),
      netSalary: 38000,
      leaveBalanceDays: 12,
    },
    {
      firstName: "Mustafa",
      lastName: "Arslan",
      title: "Depo Sorumlusu",
      email: "m.arslan@demokobi.com.tr",
      hireDate: new Date("2022-03-14"),
      netSalary: 28000,
      leaveBalanceDays: 6,
    },
    {
      firstName: "Zeynep",
      lastName: "Öztürk",
      title: "İdari Asistan",
      email: "z.ozturk@demokobi.com.tr",
      hireDate: new Date("2023-05-02"),
      netSalary: 24000,
      leaveBalanceDays: 4,
    },
  ];

  const empMap: Record<string, Employee> = {};
  for (const e of demoEmployees) {
    const key = `${e.firstName}_${e.lastName}`;
    const existing = await prisma.employee.findFirst({
      where: { tenantId: tenant.id, firstName: e.firstName, lastName: e.lastName },
    });
    if (existing) {
      empMap[key] = existing;
    } else {
      empMap[key] = await prisma.employee.create({
        data: { tenantId: tenant.id, ...e },
      });
    }
  }

  // ── Personel Maaş Ödemeleri (son 2 ay) ────────────────────────────────────
  const payMonths = [new Date("2026-11-30"), new Date("2026-12-31")];
  for (const emp of Object.values(empMap)) {
    for (const payDate of payMonths) {
      const existing = await prisma.employeePayment.findFirst({
        where: { tenantId: tenant.id, employeeId: emp.id, paymentDate: payDate, type: "SALARY" },
      });
      if (!existing) {
        await prisma.employeePayment.create({
          data: {
            tenantId: tenant.id,
            employeeId: emp.id,
            type: "SALARY",
            amount: emp.netSalary,
            paymentDate: payDate,
            method: "EFT_WIRE",
            bankAccountId: bankTRY.id,
            notes: `${payDate.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })} maaş ödemesi`,
          },
        });
      }
    }
  }

  // ── Araç Filosu ───────────────────────────────────────────────────────────
  const demoVehicles = [
    {
      plate: "34 DKB 001",
      brandModel: "Ford Transit Cargo 2.0 TDCi",
      year: 2022,
      currentKm: 87450,
      trafficInsuranceDue: new Date("2027-02-28"),
      kaskoDue: new Date("2027-02-28"),
      inspectionDue: new Date("2026-08-15"),
    },
    {
      plate: "34 DKB 002",
      brandModel: "Volkswagen Caddy 2.0 TDI",
      year: 2021,
      currentKm: 124300,
      trafficInsuranceDue: new Date("2026-11-30"),
      kaskoDue: new Date("2026-11-30"),
      inspectionDue: new Date("2027-01-20"),
    },
    {
      plate: "34 AYS 445",
      brandModel: "Toyota Corolla 1.8 Hybrid",
      year: 2023,
      currentKm: 42600,
      trafficInsuranceDue: new Date("2027-04-30"),
      kaskoDue: new Date("2027-04-30"),
      inspectionDue: new Date("2027-04-30"),
    },
  ];

  for (const v of demoVehicles) {
    const vehicle = await prisma.vehicle.upsert({
      where: { tenantId_plate: { tenantId: tenant.id, plate: v.plate } },
      update: {},
      create: { tenantId: tenant.id, ...v },
    });

    // Bakım kaydı
    const existingMaint = await prisma.vehicleMaintenance.findFirst({
      where: { tenantId: tenant.id, vehicleId: vehicle.id },
    });
    if (!existingMaint) {
      await prisma.vehicleMaintenance.create({
        data: {
          tenantId: tenant.id,
          vehicleId: vehicle.id,
          maintenanceDate: new Date("2026-10-15"),
          kmAtService: v.currentKm - 5000,
          cost: 4800,
          serviceProvider: "Yetkili Servis İstanbul",
          description: "Periyodik bakım: yağ, filtre, fren kontrolü",
        },
      });
    }
  }

  // ── Demirbaşlar ───────────────────────────────────────────────────────────
  const demoAssets = [
    {
      code: "DMR-001",
      name: 'Lenovo ThinkPad X1 Carbon 14"',
      category: "Bilgisayar",
      serialNumber: "LNV2024-001",
      purchaseDate: new Date("2024-02-15"),
      purchasePrice: 48500,
    },
    {
      code: "DMR-002",
      name: 'Lenovo ThinkPad X1 Carbon 14"',
      category: "Bilgisayar",
      serialNumber: "LNV2024-002",
      purchaseDate: new Date("2024-02-15"),
      purchasePrice: 48500,
    },
    {
      code: "DMR-003",
      name: "HP LaserJet Pro M428fdw",
      category: "Yazıcı",
      serialNumber: "HPJ2023-442",
      purchaseDate: new Date("2023-07-10"),
      purchasePrice: 12800,
    },
    {
      code: "DMR-004",
      name: "LG 27UK850-W 4K Monitör",
      category: "Monitör",
      serialNumber: "LGM-20240055",
      purchaseDate: new Date("2024-02-15"),
      purchasePrice: 8900,
    },
    {
      code: "DMR-005",
      name: "iPhone 15 Pro 256GB",
      category: "Telefon",
      serialNumber: "APL15PRO-0023",
      purchaseDate: new Date("2024-01-20"),
      purchasePrice: 54999,
    },
    {
      code: "DMR-006",
      name: "Çelik Ofis Dolabı (5 raf)",
      category: "Mobilya",
      purchaseDate: new Date("2022-09-01"),
      purchasePrice: 6500,
    },
  ];

  for (const a of demoAssets) {
    const existing = await prisma.asset.findFirst({ where: { tenantId: tenant.id, code: a.code } });
    if (!existing) {
      const asset = await prisma.asset.create({
        data: { tenantId: tenant.id, status: "IN_STOCK", ...a },
      });
      // İlk iki bilgisayarı personele zimmetle
      let assignedEmployee: Employee | undefined;
      if (a.code === "DMR-001") assignedEmployee = empMap.Ahmet_Yılmaz;
      if (a.code === "DMR-002") assignedEmployee = empMap.Mehmet_Demir;
      if (a.code === "DMR-005") assignedEmployee = empMap.Fatma_Kaya;

      if (assignedEmployee) {
        await prisma.assetAssignment.create({
          data: {
            tenantId: tenant.id,
            assetId: asset.id,
            employeeId: assignedEmployee.id,
            action: "ASSIGN",
            actionDate: a.purchaseDate,
            notes: "Satın alma ile birlikte zimmetlendi",
          },
        });
        await prisma.asset.update({ where: { id: asset.id }, data: { status: "ASSIGNED" } });
      }
    }
  }

  // ── Çekler ─────────────────────────────────────────────────────────────────
  const demoCheques = [
    {
      direction: "PORTFOLIO" as const,
      chequeNumber: "CHQ-2026-0001",
      bankName: "Türkiye İş Bankası",
      dueDate: new Date("2027-01-15"),
      amount: 48000,
      currency: "TRY",
      status: "IN_PORTFOLIO" as const,
      counterpartyCode: "C-001",
      notes: "Kasım 2026 tahsilat çeki",
    },
    {
      direction: "PORTFOLIO" as const,
      chequeNumber: "CHQ-2026-0002",
      bankName: "Ziraat Bankası",
      dueDate: new Date("2027-02-28"),
      amount: 72500,
      currency: "TRY",
      status: "IN_PORTFOLIO" as const,
      counterpartyCode: "C-003",
      notes: "Proje ödemesi çeki",
    },
    {
      direction: "GIVEN" as const,
      chequeNumber: "CHQ-2026-0010",
      bankName: "Örnek İş Bankası",
      dueDate: new Date("2027-01-31"),
      amount: 35000,
      currency: "TRY",
      status: "IN_PORTFOLIO" as const,
      counterpartyCode: "S-001",
      notes: "Hammadde alımı ödeme çeki",
    },
  ];

  for (const c of demoCheques) {
    const existing = await prisma.cheque.findFirst({
      where: { tenantId: tenant.id, chequeNumber: c.chequeNumber },
    });
    if (!existing) {
      await prisma.cheque.create({
        data: {
          tenantId: tenant.id,
          direction: c.direction,
          chequeNumber: c.chequeNumber,
          bankName: c.bankName,
          dueDate: c.dueDate,
          amount: c.amount,
          currency: c.currency,
          status: c.status,
          counterpartyId: cpMap[c.counterpartyCode].id,
          notes: c.notes,
        },
      });
    }
  }

  // ── Döviz Kurları ──────────────────────────────────────────────────────────
  const rateRows = [
    { currencyCode: "USD", buyingRate: 38.42, sellingRate: 38.56, effectiveDate: new Date("2026-12-01") },
    { currencyCode: "EUR", buyingRate: 41.18, sellingRate: 41.35, effectiveDate: new Date("2026-12-01") },
    { currencyCode: "GBP", buyingRate: 48.65, sellingRate: 48.88, effectiveDate: new Date("2026-12-01") },
    { currencyCode: "USD", buyingRate: 38.65, sellingRate: 38.8, effectiveDate: new Date("2026-12-15") },
    { currencyCode: "EUR", buyingRate: 41.42, sellingRate: 41.6, effectiveDate: new Date("2026-12-15") },
  ];
  for (const r of rateRows) {
    await prisma.currencyRate.upsert({
      where: {
        tenantId_currencyCode_effectiveDate_source: {
          tenantId: tenant.id,
          currencyCode: r.currencyCode,
          effectiveDate: r.effectiveDate,
          source: "TCMB",
        },
      },
      update: {},
      create: { tenantId: tenant.id, ...r, source: "TCMB" },
    });
  }

  // ── Faturalar ──────────────────────────────────────────────────────────────
  const invoiceExists = await prisma.invoice.findFirst({ where: { tenantId: tenant.id } });
  if (!invoiceExists) {
    // Satış faturası 1 — Anadolu Makine
    const inv1 = await prisma.invoice.create({
      data: {
        tenantId: tenant.id,
        invoiceNumber: "FTR2026000000001",
        type: "SALES",
        counterpartyId: cpMap["C-001"].id,
        issueDate: new Date("2026-11-05"),
        dueDate: new Date("2026-12-05"),
        currency: "TRY",
        status: "PAID",
        subtotal: 19500,
        vatTotal: 3900,
        grandTotal: 23400,
        payableTotal: 23400,
        paidAmount: 23400,
        counterpartyAmount: 23400,
        notes: "Pompa ve boru teslimatı",
      },
    });
    await prisma.invoiceItem.createMany({
      data: [
        {
          invoiceId: inv1.id,
          productId: prodMap["STK-001"].id,
          description: "Endüstriyel Pompa X200",
          quantity: 2,
          unitPrice: 6500,
          vatRate: 20,
          netAmount: 13000,
          vatAmount: 2600,
          lineTotal: 15600,
        },
        {
          invoiceId: inv1.id,
          productId: prodMap["STK-002"].id,
          description: 'Paslanmaz Boru 2"',
          quantity: 25,
          unitPrice: 260,
          vatRate: 20,
          netAmount: 6500,
          vatAmount: 1300,
          lineTotal: 7800,
        },
      ],
    });

    // Satış faturası 2 — Mavi Teknoloji (montaj + danışmanlık)
    const inv2 = await prisma.invoice.create({
      data: {
        tenantId: tenant.id,
        invoiceNumber: "FTR2026000000002",
        type: "SALES",
        counterpartyId: cpMap["C-003"].id,
        issueDate: new Date("2026-11-18"),
        dueDate: new Date("2026-12-18"),
        currency: "TRY",
        status: "PARTIAL_PAID",
        subtotal: 32500,
        vatTotal: 6500,
        grandTotal: 39000,
        payableTotal: 39000,
        paidAmount: 15000,
        counterpartyAmount: 39000,
        notes: "Kasım 2026 montaj ve danışmanlık paketi",
      },
    });
    await prisma.invoiceItem.createMany({
      data: [
        {
          invoiceId: inv2.id,
          productId: prodMap["HZM-001"].id,
          description: "Montaj ve Devreye Alma (14 saat)",
          quantity: 14,
          unitPrice: 1500,
          vatRate: 20,
          netAmount: 21000,
          vatAmount: 4200,
          lineTotal: 25200,
        },
        {
          invoiceId: inv2.id,
          productId: prodMap["HZM-003"].id,
          description: "Proje Danışmanlığı (5 saat)",
          quantity: 5,
          unitPrice: 2200,
          vatRate: 20,
          netAmount: 11000,
          vatAmount: 2200,
          lineTotal: 13200,
        },
      ],
    });

    // Alış faturası — Marmara Hammadde
    const inv3 = await prisma.invoice.create({
      data: {
        tenantId: tenant.id,
        invoiceNumber: "ALF2026000000001",
        type: "PURCHASE",
        counterpartyId: cpMap["S-001"].id,
        issueDate: new Date("2026-11-10"),
        dueDate: new Date("2026-12-10"),
        currency: "TRY",
        status: "POSTED",
        subtotal: 42500,
        vatTotal: 8500,
        grandTotal: 51000,
        payableTotal: 51000,
        paidAmount: 0,
        counterpartyAmount: 51000,
        notes: "Aralık hammadde siparişi",
      },
    });
    await prisma.invoiceItem.createMany({
      data: [
        {
          invoiceId: inv3.id,
          productId: prodMap["STK-003"].id,
          description: "Redüktör Dişlisi R45",
          quantity: 30,
          unitPrice: 850,
          vatRate: 20,
          netAmount: 25500,
          vatAmount: 5100,
          lineTotal: 30600,
        },
        {
          invoiceId: inv3.id,
          productId: prodMap["MMD-001"].id,
          description: "Alüminyum Profil 6063",
          quantity: 200,
          unitPrice: 95,
          vatRate: 20,
          netAmount: 19000,
          vatAmount: 3800,
          lineTotal: 22800,
        },
      ],
    });

    // Satış faturası 3 — Euro Trade (EUR dövizli)
    const inv4 = await prisma.invoice.create({
      data: {
        tenantId: tenant.id,
        invoiceNumber: "FTR2026000000003",
        type: "SALES",
        counterpartyId: cpMap["C-002"].id,
        issueDate: new Date("2026-12-01"),
        dueDate: new Date("2027-01-01"),
        currency: "EUR",
        exchangeRate: 41.18,
        subtotal: 4200,
        vatTotal: 0,
        grandTotal: 4200,
        payableTotal: 4200,
        paidAmount: 0,
        counterpartyAmount: 4200,
        notes: "Export invoice — machinery components",
      },
    });
    await prisma.invoiceItem.create({
      data: {
        invoiceId: inv4.id,
        productId: prodMap["STK-004"].id,
        description: "Elektrik Panosu 3F",
        quantity: 1,
        unitPrice: 4200,
        vatRate: 0,
        netAmount: 4200,
        vatAmount: 0,
        lineTotal: 4200,
      },
    });

    // Satış faturası 4 — Bozkurt İnşaat (teknik servis)
    const inv5 = await prisma.invoice.create({
      data: {
        tenantId: tenant.id,
        invoiceNumber: "FTR2026000000004",
        type: "SALES",
        counterpartyId: cpMap["C-004"].id,
        issueDate: new Date("2026-12-10"),
        dueDate: new Date("2027-01-10"),
        currency: "TRY",
        status: "POSTED",
        subtotal: 18000,
        vatTotal: 3600,
        grandTotal: 21600,
        payableTotal: 21600,
        paidAmount: 0,
        counterpartyAmount: 21600,
        notes: "Kasım–Aralık teknik servis hizmeti",
      },
    });
    await prisma.invoiceItem.create({
      data: {
        invoiceId: inv5.id,
        productId: prodMap["HZM-002"].id,
        description: "Teknik Servis & Bakım (4 gün)",
        quantity: 4,
        unitPrice: 4500,
        vatRate: 20,
        netAmount: 18000,
        vatAmount: 3600,
        lineTotal: 21600,
      },
    });

    console.log("✅ 5 demo fatura oluşturuldu.");
  } else {
    console.log("ℹ️  Faturalar zaten mevcut, atlandı.");
  }

  // ── Giderler ───────────────────────────────────────────────────────────────
  const expenseExists = await prisma.expense.findFirst({ where: { tenantId: tenant.id } });
  if (!expenseExists) {
    const expenses = [
      {
        categoryName: "Kira",
        title: "Aralık 2026 Ofis Kirası",
        amount: 28000,
        expenseDate: new Date("2026-12-01"),
        paymentMethod: "EFT_WIRE" as const,
        bankAccountId: bankTRY.id,
      },
      {
        categoryName: "Elektrik & Su",
        title: "Kasım 2026 Elektrik Faturası",
        amount: 4250,
        expenseDate: new Date("2026-11-25"),
        paymentMethod: "EFT_WIRE" as const,
        bankAccountId: bankTRY.id,
      },
      {
        categoryName: "İletişim & İnternet",
        title: "Kasım 2026 GSM & İnternet",
        amount: 3800,
        expenseDate: new Date("2026-11-20"),
        paymentMethod: "EFT_WIRE" as const,
        bankAccountId: bankTRY.id,
      },
      {
        categoryName: "Ulaşım & Yakıt",
        title: "Araç Yakıt (Kasım 2026)",
        amount: 8600,
        expenseDate: new Date("2026-11-30"),
        paymentMethod: "CASH" as const,
        cashRegisterId: cashTRY.id,
      },
      {
        categoryName: "Genel Ofis",
        title: "Kırtasiye ve Ofis Malzemeleri",
        amount: 1850,
        expenseDate: new Date("2026-11-15"),
        paymentMethod: "CASH" as const,
        cashRegisterId: cashTRY.id,
      },
      {
        categoryName: "Bakım & Onarım",
        title: "Araç Periyodik Bakım",
        amount: 4800,
        expenseDate: new Date("2026-10-15"),
        paymentMethod: "EFT_WIRE" as const,
        bankAccountId: bankTRY.id,
      },
      {
        categoryName: "Pazarlama & Reklam",
        title: "Dijital Reklam (Google Ads — Kasım)",
        amount: 6500,
        expenseDate: new Date("2026-11-30"),
        paymentMethod: "CREDIT_CARD" as const,
      },
      {
        categoryName: "Sigorta",
        title: "Araç Trafik Sigortası Yenilemesi",
        amount: 3200,
        expenseDate: new Date("2026-11-01"),
        paymentMethod: "EFT_WIRE" as const,
        bankAccountId: bankTRY.id,
      },
    ];

    for (const e of expenses) {
      await prisma.expense.create({
        data: {
          tenantId: tenant.id,
          categoryId: expCatMap[e.categoryName].id,
          title: e.title,
          amount: e.amount,
          expenseDate: e.expenseDate,
          paymentMethod: e.paymentMethod,
          cashRegisterId: e.cashRegisterId ?? null,
          bankAccountId: e.bankAccountId ?? null,
        },
      });
    }
    console.log(`✅ ${expenses.length} demo gider oluşturuldu.`);
  } else {
    console.log("ℹ️  Giderler zaten mevcut, atlandı.");
  }

  // ── Teklifler ──────────────────────────────────────────────────────────────
  const quoteExists = await prisma.quote.findFirst({ where: { tenantId: tenant.id } });
  if (!quoteExists) {
    const q1 = await prisma.quote.create({
      data: {
        tenantId: tenant.id,
        quoteNumber: "TKF2026000001",
        counterpartyId: cpMap["C-004"].id,
        issueDate: new Date("2026-12-05"),
        validUntil: new Date("2027-01-05"),
        status: "SENT",
        currency: "TRY",
        subtotal: 45500,
        vatTotal: 9100,
        totalAmount: 54600,
        totalCost: 32000,
        profitMarginPct: 29.7,
        notes: "2027 yılı yıllık bakım ve ekipman teklifimizdir.",
      },
    });
    await prisma.quoteItem.createMany({
      data: [
        {
          quoteId: q1.id,
          productId: prodMap["STK-001"].id,
          quantity: 3,
          unitCost: 4200,
          unitPrice: 6500,
          vatRate: 20,
          lineTotal: 23400,
        },
        {
          quoteId: q1.id,
          productId: prodMap["HZM-002"].id,
          quantity: 5,
          unitCost: 0,
          unitPrice: 4500,
          vatRate: 20,
          lineTotal: 27000,
        },
      ],
    });
    console.log("✅ 1 demo teklif oluşturuldu.");
  }

  // ── Demo kullanıcı ────────────────────────────────────────────────────────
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

  // İkinci kullanıcı: muhasebeci rolüyle
  const muhasEmail = process.env.SEED_MUHAS_EMAIL ?? "muhasebeci@onmuhasebe.test";
  const muhasPassword = process.env.SEED_MUHAS_PASSWORD ?? "Muhas12345!";
  const muhasUser = await prisma.user.upsert({
    where: { email: muhasEmail },
    update: { tenantId: tenant.id, roleId: muhasebeci.id, isActive: true },
    create: {
      name: "Demo Muhasebeci",
      email: muhasEmail,
      emailVerified: true,
      tenantId: tenant.id,
      roleId: muhasebeci.id,
    },
  });
  const muhasCred = await prisma.account.findFirst({ where: { userId: muhasUser.id, providerId: "credential" } });
  if (!muhasCred) {
    await prisma.account.create({
      data: {
        userId: muhasUser.id,
        accountId: muhasUser.id,
        providerId: "credential",
        password: await hashPassword(muhasPassword),
      },
    });
  }

  console.log("✅ Demo firma hazır:", tenant.name);
  console.log("   Yönetici:", demoEmail);
  console.log("   Muhasebeci:", muhasEmail);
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

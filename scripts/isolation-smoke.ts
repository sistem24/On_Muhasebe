/**
 * Firma izolasyonu duman testi (gerçek veritabanı). İki geçici firma oluşturur, ORM korumasını ve AI sandbox'ını
 * dener, sonunda firmaları siler (cascade). Kullanım: npm run test:isolation
 */
import "dotenv/config";

import { isSandboxAvailable, runSandboxQuery, SANDBOX_TABLES } from "../src/lib/ai/sandbox";
import { prisma, prismaUnscoped, TenantScopeError } from "../src/lib/prisma";

function check(label: string, condition: boolean, detail = "") {
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) process.exitCode = 1;
}

async function expectSandboxFail(label: string, tenantId: string, sql: string) {
  try {
    const res = await runSandboxQuery({ tenantId, sql, tables: SANDBOX_TABLES });
    check(label, false, `beklenmedik sonuç: ${JSON.stringify(res.rows).slice(0, 120)}`);
  } catch (err) {
    check(label, true, err instanceof Error ? err.message.split("\n")[0] : String(err));
  }
}

async function main() {
  const stamp = Date.now().toString(36);
  const [a, b] = await Promise.all(
    ["a", "b"].map((x) =>
      prismaUnscoped.tenant.create({ data: { name: `İzolasyon ${x.toUpperCase()}`, slug: `izolasyon-${x}-${stamp}` } }),
    ),
  );

  try {
    await prisma.counterparty.create({ data: { tenantId: a.id, code: "ISO-A", name: "A Gizli Müşteri" } });
    await prisma.counterparty.create({ data: { tenantId: b.id, code: "ISO-B", name: "B Gizli Müşteri" } });

    // 1) ORM koruması
    try {
      await prisma.counterparty.findMany({ where: { code: "ISO-A" } });
      check("tenantId'siz sorgu engellenir", false);
    } catch (err) {
      check("tenantId'siz sorgu engellenir", err instanceof TenantScopeError);
    }
    try {
      await prisma.counterparty.create({ data: { code: "ISO-X", name: "Sahipsiz" } as never });
      check("tenantId'siz kayıt engellenir", false);
    } catch (err) {
      check("tenantId'siz kayıt engellenir", err instanceof TenantScopeError);
    }
    const seenByA = await prisma.counterparty.findMany({ where: { tenantId: a.id } });
    check("A firması yalnız kendi carisini görür", seenByA.length === 1 && seenByA[0]?.code === "ISO-A");
    const bRecord = await prisma.counterparty.findFirst({ where: { tenantId: b.id } });
    const crossLookup = await prisma.counterparty.findFirst({ where: { id: bRecord?.id, tenantId: a.id } });
    check("A, B'nin kaydını id ile bulamaz", crossLookup === null);

    // 2) AI sandbox
    if (!(await isSandboxAvailable())) {
      console.log("↷ AI sandbox kurulu değil; sandbox denetimleri atlandı.");
      return;
    }
    const resA = await runSandboxQuery({
      tenantId: a.id,
      sql: "SELECT code, name FROM counterparties",
      tables: SANDBOX_TABLES,
    });
    check(
      "Sandbox: A yalnız kendi satırını görür",
      resA.rows.length === 1 && resA.rows[0]?.code === "ISO-A",
      JSON.stringify(resA.rows),
    );
    const resB = await runSandboxQuery({
      tenantId: b.id,
      sql: "SELECT code FROM counterparties",
      tables: SANDBOX_TABLES,
    });
    check("Sandbox: B yalnız kendi satırını görür", resB.rows.length === 1 && resB.rows[0]?.code === "ISO-B");
    const orTrue = await runSandboxQuery({
      tenantId: a.id,
      sql: "SELECT code FROM counterparties WHERE 1=1 OR true",
      tables: SANDBOX_TABLES,
    });
    check("Sandbox: OR 1=1 filtreyi aşamaz", orTrue.rows.length === 1);
    const who = await runSandboxQuery({ tenantId: a.id, sql: "SELECT current_user AS u", tables: SANDBOX_TABLES });
    check("Sandbox: sorgu yetkisiz rolle çalışır", who.rows[0]?.u === "onmuhasebe_ai_reader", String(who.rows[0]?.u));

    await expectSandboxFail("Sandbox: ana tabloya erişim reddedilir", a.id, "SELECT * FROM public.counterparties");
    await expectSandboxFail("Sandbox: oturum tablosu okunamaz", a.id, 'SELECT * FROM public."session"');
    await expectSandboxFail("Sandbox: rol değiştirme reddedilir", a.id, "SELECT set_config('role', 'none', true) AS r");
    await expectSandboxFail(
      "Sandbox: iç içe sorguyla ana tabloya erişilemez",
      a.id,
      "SELECT query_to_xml('select * from public.counterparties', false, false, '') AS x",
    );
    await expectSandboxFail(
      "Sandbox: veri değiştirilemez",
      a.id,
      "WITH d AS (DELETE FROM counterparties RETURNING id) SELECT * FROM d",
    );
    await expectSandboxFail("Sandbox: zaman aşımı uygulanır", a.id, "SELECT pg_sleep(10)");
  } finally {
    await prismaUnscoped.tenant.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    console.log("↺ Geçici firmalar silindi.");
  }
}

async function run() {
  try {
    await main();
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await prismaUnscoped.$disconnect();
    // AI sandbox havuzu açık kalır; süreci beklemeden sonlandır.
    process.exit();
  }
}

void run();

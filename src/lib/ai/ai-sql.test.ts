import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { DATABASE_URL: "postgresql://x", GEMINI_API_KEY: undefined } }));

const { buildFallbackSql, validateReadOnlyTenantSql, validateSandboxSql } = await import("./read-only-sql");
const { buildViewSql, SANDBOX_TABLES, sandboxTablesFor } = await import("./sandbox");

describe("hazır sorgu kataloğu", () => {
  const questions = ["alış faturaları", "satış faturası", "personel maaş", "çekler", "stok", "kasa", "cariler"];

  it("her katalog sorgusu firma filtresi içerir ve salt-okunurdur", () => {
    for (const q of questions) {
      const { sql } = buildFallbackSql(q, { canSeePayroll: true });
      expect(validateReadOnlyTenantSql(sql).ok, q).toBe(true);
    }
  });

  it("İK yetkisi olmadan maaş sorgusu dönmez", () => {
    expect(buildFallbackSql("personel maaşları", { canSeePayroll: false }).sql).not.toContain("employees");
    expect(buildFallbackSql("personel maaşları", { canSeePayroll: true }).sql).toContain("employees");
  });
});

describe("validateSandboxSql", () => {
  it("tek SELECT/WITH sorgusunu kabul eder", () => {
    expect(validateSandboxSql("SELECT code FROM counterparties LIMIT 5;")).toEqual({
      ok: true,
      sql: "SELECT code FROM counterparties LIMIT 5",
    });
    expect(validateSandboxSql("WITH x AS (SELECT 1 AS n) SELECT n FROM x").ok).toBe(true);
    expect(validateSandboxSql('SELECT name AS "Offset Değeri" FROM products OFFSET 10').ok).toBe(true);
  });

  it("çoklu ifade, yorum, parametre ve yazma komutlarını reddeder", () => {
    for (const sql of [
      "SELECT 1; DROP TABLE invoices",
      "SELECT 1 -- yorum",
      "SELECT * FROM invoices WHERE id = $1",
      "DELETE FROM invoices",
      "SELECT 1 UNION SELECT 2 INTO x",
      "SELECT set_config('role','none',true) FROM x; RESET ROLE",
    ]) {
      expect(validateSandboxSql(sql).ok, sql).toBe(false);
    }
  });
});

describe("sandbox görünümleri", () => {
  it("firma kimliğini sabit yazar, alt tabloyu üst tablo üzerinden süzer", () => {
    const invoices = SANDBOX_TABLES.find((t) => t.name === "invoices");
    const items = SANDBOX_TABLES.find((t) => t.name === "invoice_items");
    if (!invoices || !items) throw new Error("katalog eksik");
    expect(buildViewSql(invoices, "cm123abc")).toContain("WHERE t.tenant_id = 'cm123abc'");
    expect(buildViewSql(items, "cm123abc")).toContain(
      "JOIN public.invoices p ON p.id = t.invoice_id WHERE p.tenant_id",
    );
  });

  it("geçersiz firma kimliğini reddeder", () => {
    const table = SANDBOX_TABLES[0];
    if (!table) throw new Error("katalog boş");
    expect(() => buildViewSql(table, "x' OR '1'='1")).toThrow();
  });

  it("maaş tablosu yalnız İK yetkisiyle görünür", () => {
    expect(sandboxTablesFor(["report:read"]).some((t) => t.name === "employees")).toBe(false);
    expect(sandboxTablesFor(["report:read", "hr:manage"]).some((t) => t.name === "employees")).toBe(true);
  });
});

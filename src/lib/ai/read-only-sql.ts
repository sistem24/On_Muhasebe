import { env } from "@/lib/env";

const FORBIDDEN_KEYWORDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "CREATE",
  "GRANT",
  "REVOKE",
  "COPY",
  "EXECUTE",
  "EXEC",
  "CALL",
  "MERGE",
  "UPSERT",
  "VACUUM",
  "REINDEX",
  "CLUSTER",
  "LOCK",
  "SET",
  "SHOW",
  "INTO",
] as const;

const RESTRICTED_TABLES = ["user", "session", "account", "verification", "e_integrator_configs"] as const;

export function validateReadOnlyTenantSql(rawSql: string): { ok: true; sql: string } | { ok: false; error: string } {
  const trimmed = rawSql.trim().replace(/;+\s*$/, "");

  if (!trimmed) {
    return { ok: false, error: "Boş SQL sorgusu çalıştırılamaz." };
  }

  if (trimmed.includes(";")) {
    return { ok: false, error: "Çoklu SQL ifadesine izin verilmez." };
  }

  if (trimmed.includes("--") || trimmed.includes("/*") || trimmed.includes("*/")) {
    return { ok: false, error: "SQL yorum bloklarına izin verilmez." };
  }

  const upper = trimmed.toUpperCase();
  if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
    return { ok: false, error: "Yalnızca salt-okunur SELECT sorgularına izin verilir." };
  }

  for (const kw of FORBIDDEN_KEYWORDS) {
    const regex = new RegExp(`\\b${kw}\\b`, "i");
    if (regex.test(trimmed)) {
      return { ok: false, error: `Güvenlik kuralı: '${kw}' komutu engellendi.` };
    }
  }

  for (const tbl of RESTRICTED_TABLES) {
    const regex = new RegExp(`\\b${tbl}\\b`, "i");
    if (regex.test(trimmed)) {
      return { ok: false, error: `Güvenlik kuralı: '${tbl}' tablosuna AI sorgusu erişemez.` };
    }
  }

  if (!/\btenant_id\s*=\s*\$1\b/i.test(trimmed)) {
    return { ok: false, error: "Sorgu mutlaka aktif firma izolasyonu (`tenant_id = $1`) içermelidir." };
  }

  return { ok: true, sql: trimmed };
}

const SCHEMA_SUMMARY = `
PostgreSQL tabloları (her tabloda tenant_id sütunu zorunlu ve $1 parametresi olarak verilmelidir):
- counterparties (id, tenant_id, code, type, name, currency, balance, is_active)
- products (id, tenant_id, code, name, kind, unit, purchase_price, sale_price, vat_rate, stock_quantity, critical_level)
- invoices (id, tenant_id, invoice_number, type ['SALES','PURCHASE','SALES_RETURN','PURCHASE_RETURN'], counterparty_id, issue_date, due_date, currency, subtotal, vat_total, grand_total, paid_amount, status)
- invoice_items (id, invoice_id, product_id, quantity, unit_price, discount_rate, vat_rate, line_total)
- cash_registers (id, tenant_id, name, currency, balance)
- bank_accounts (id, tenant_id, bank_name, currency, balance)
- cheques (id, tenant_id, direction ['PORTFOLIO','GIVEN'], cheque_number, bank_name, due_date, amount, currency, status)
- expenses (id, tenant_id, title, amount, currency, expense_date, payment_method)
- employees (id, tenant_id, first_name, last_name, title, hire_date, net_salary, leave_balance_days, is_active)
- vehicles (id, tenant_id, plate, brand_model, current_km, traffic_insurance_due, kasko_due)
`;

export function buildFallbackSql(question: string): { sql: string; explanation: string } {
  const q = question.toLowerCase();

  if (q.includes("alış") && q.includes("fatura")) {
    return {
      sql: `SELECT invoice_number AS "Fatura No", issue_date AS "Tarih", grand_total AS "Tutar", currency AS "Döviz", status AS "Durum"
FROM invoices
WHERE tenant_id = $1 AND type = 'PURCHASE' AND issue_date >= CURRENT_DATE - INTERVAL '6 months'
ORDER BY issue_date DESC
LIMIT 50`,
      explanation: "Son 6 aydaki alış faturaları listelendi.",
    };
  }

  if (q.includes("satış") && q.includes("fatura")) {
    return {
      sql: `SELECT invoice_number AS "Fatura No", issue_date AS "Tarih", grand_total AS "Tutar", currency AS "Döviz", status AS "Durum"
FROM invoices
WHERE tenant_id = $1 AND type = 'SALES'
ORDER BY issue_date DESC
LIMIT 50`,
      explanation: "Satış faturaları listelendi.",
    };
  }

  if (q.includes("çalışan") || q.includes("personel") || q.includes("maaş")) {
    return {
      sql: `SELECT first_name || ' ' || last_name AS "Ad Soyad", COALESCE(title, '-') AS "Görev", net_salary AS "Net Maaş", leave_balance_days AS "Kalan İzin"
FROM employees
WHERE tenant_id = $1 AND is_active = true
ORDER BY first_name ASC
LIMIT 50`,
      explanation: "Aktif personel ve maaş/izin bilgileri listelendi.",
    };
  }

  if (q.includes("çek")) {
    return {
      sql: `SELECT cheque_number AS "Çek No", bank_name AS "Banka", due_date AS "Vade", amount AS "Tutar", currency AS "Döviz", status AS "Durum"
FROM cheques
WHERE tenant_id = $1 AND status = 'IN_PORTFOLIO'
ORDER BY due_date ASC
LIMIT 50`,
      explanation: "Portföydeki çekler listelendi.",
    };
  }

  if (q.includes("en çok sat") || q.includes("stok")) {
    return {
      sql: `SELECT code AS "Kod", name AS "Ürün/Hizmet", stock_quantity AS "Mevcut Stok", critical_level AS "Kritik Eşik", sale_price AS "Satış Fiyatı"
FROM products
WHERE tenant_id = $1 AND is_active = true
ORDER BY stock_quantity ASC
LIMIT 50`,
      explanation: "Stok kartları ve mevcut miktarlar listelendi.",
    };
  }

  if (q.includes("kasa") || q.includes("banka") || q.includes("nakit")) {
    return {
      sql: `SELECT name AS "Hesap", currency AS "Döviz", balance AS "Bakiye"
FROM cash_registers
WHERE tenant_id = $1 AND is_active = true
ORDER BY balance DESC
LIMIT 30`,
      explanation: "Kasa hesapları ve güncel bakiyeleri listelendi.",
    };
  }

  return {
    sql: `SELECT code AS "Cari Kodu", name AS "Cari Unvan", type AS "Tür", balance AS "Bakiye", currency AS "Döviz"
FROM counterparties
WHERE tenant_id = $1 AND is_active = true
ORDER BY ABS(balance) DESC
LIMIT 25`,
    explanation: "Bakiyeye göre öne çıkan cari hesaplar listelendi.",
  };
}

export async function generateTenantReadOnlySql(question: string): Promise<{ sql: string; explanation: string }> {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return buildFallbackSql(question);
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Sen yalnızca PostgreSQL SELECT sorgusu üreten bir asistansın.
Kurallar:
1) Sadece tek bir SELECT sorgusu üret. Noktalı virgül, yorum, DML/DDL yasak.
2) Her sorguda mutlaka WHERE tenant_id = $1 filtresi kullan.
3) LIMIT 50 ekle.
4) Sadece JSON döndür: {"sql": "...", "explanation": "..."}
Şema:
${SCHEMA_SUMMARY}
Kullanıcı sorusu: ${question}`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      },
    );

    if (!response.ok) {
      return buildFallbackSql(question);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return buildFallbackSql(question);

    const parsed = JSON.parse(rawText) as { sql?: string; explanation?: string };
    if (!parsed.sql) return buildFallbackSql(question);

    return {
      sql: parsed.sql,
      explanation: parsed.explanation ?? "Sorgu çalıştırıldı.",
    };
  } catch {
    return buildFallbackSql(question);
  }
}

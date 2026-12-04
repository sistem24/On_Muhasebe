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

/**
 * Hazır sorgu kataloğu (güvenilir SQL, `tenant_id = $1`). Personel/maaş sorgusu yalnız İK yetkisiyle döner.
 */
export function buildFallbackSql(
  question: string,
  options: { canSeePayroll: boolean } = { canSeePayroll: false },
): { sql: string; explanation: string } {
  const q = question.toLocaleLowerCase("tr-TR");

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

  if (options.canSeePayroll && (q.includes("çalışan") || q.includes("personel") || q.includes("maaş"))) {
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

const SANDBOX_FORBIDDEN = [...FORBIDDEN_KEYWORDS, "RESET", "LISTEN", "NOTIFY", "PREPARE", "DEALLOCATE"] as const;

/**
 * Sandbox'ta çalışacak, dil modelinin ürettiği sorgu için ön denetim. Asıl güvenlik veritabanı sandbox'ındadır
 * (yetkisiz rol + firma görünümleri); bu kontrol yalnızca bariz hataları erken ve anlaşılır biçimde reddeder.
 */
export function validateSandboxSql(rawSql: string): { ok: true; sql: string } | { ok: false; error: string } {
  const trimmed = rawSql.trim().replace(/;+\s*$/, "");
  if (!trimmed) return { ok: false, error: "Boş SQL sorgusu çalıştırılamaz." };
  if (trimmed.length > 4000) return { ok: false, error: "Sorgu çok uzun." };
  if (trimmed.includes(";")) return { ok: false, error: "Çoklu SQL ifadesine izin verilmez." };
  if (trimmed.includes("--") || trimmed.includes("/*")) return { ok: false, error: "SQL yorumlarına izin verilmez." };
  if (/\$\d/.test(trimmed)) return { ok: false, error: "Sorgu parametre içeremez." };
  const upper = trimmed.toUpperCase();
  if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
    return { ok: false, error: "Yalnızca salt-okunur SELECT sorgularına izin verilir." };
  }
  for (const kw of SANDBOX_FORBIDDEN) {
    if (new RegExp(`\\b${kw}\\b`, "i").test(trimmed)) {
      return { ok: false, error: `Güvenlik kuralı: '${kw}' ifadesi kullanılamaz.` };
    }
  }
  return { ok: true, sql: trimmed };
}

/**
 * Soruyu Gemini ile sandbox şemasına göre SQL'e çevirir. Anahtar yoksa ya da yanıt kullanılamazsa null döner
 * (çağıran hazır kataloğa düşer). Dil modeline yalnızca soru ve şema gider; firma verisi gönderilmez.
 */
export async function generateSandboxSql(
  question: string,
  schemaSummary: string,
): Promise<{ sql: string; explanation: string } | null> {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Sen bir ön muhasebe uygulaması için PostgreSQL SELECT sorgusu üreten asistansın.
Kurallar:
1) Yalnızca tek bir SELECT (veya WITH ... SELECT) sorgusu üret. Noktalı virgül, yorum, parametre ($1) ve DML/DDL yasak.
2) Aşağıdaki tablolar zaten yalnızca kullanıcının firmasına ait satırları içerir; tenant_id filtresi YAZMA.
3) Şema önekleri (public.) kullanma. Sütun takma adlarını Türkçe ve çift tırnaklı ver (ör. AS "Cari Unvan").
4) En fazla 50 satır döndür (LIMIT 50).
5) Yalnızca JSON döndür: {"sql": "...", "explanation": "Türkçe kısa açıklama"}
Tablolar:
${schemaSummary}
Kullanıcı sorusu: ${question}`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }),
      },
    );
    if (!response.ok) return null;

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const parsed = JSON.parse(rawText) as { sql?: unknown; explanation?: unknown };
    if (typeof parsed.sql !== "string" || parsed.sql.trim() === "") return null;
    return {
      sql: parsed.sql,
      explanation: typeof parsed.explanation === "string" ? parsed.explanation.slice(0, 300) : "Sorgu çalıştırıldı.",
    };
  } catch {
    return null;
  }
}

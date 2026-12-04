import { Pool } from "pg";

import { env } from "@/lib/env";
import { hasPermission, type PermissionCode } from "@/lib/rbac";

/**
 * AI serbest sorgu sandbox'ı (bkz. prisma/migrations/20261204060000_ai_sandbox).
 * Her istekte, sonunda mutlaka ROLLBACK edilen bir transaction içinde firmaya ait geçici görünümler kurulur ve
 * sorgu yetkisiz `onmuhasebe_ai_reader` rolüyle çalıştırılır. Görünümler commit edilmediği için başka oturumlar
 * tarafından görülemez; firma kimliği görünüm tanımına sabittir.
 */
export const AI_READER_ROLE = "onmuhasebe_ai_reader";
const MAX_ROWS = 200;

interface SandboxTable {
  name: string;
  description: string;
  columns: string[];
  /** Tabloda tenant_id yoksa firma filtresi bu üst tablo üzerinden kurulur */
  parent?: { table: string; foreignKey: string };
  /** AI rotasının genel izni (report:read) dışında ek izin gerekiyorsa */
  permission?: PermissionCode;
}

export const SANDBOX_TABLES: SandboxTable[] = [
  {
    name: "counterparties",
    description: "cari kartlar; type CUSTOMER/SUPPLIER/BOTH; balance carinin dövizinde (+ alacak, − borç)",
    columns: ["id", "code", "type", "name", "tax_number", "email", "phone", "currency", "balance", "is_active"],
  },
  {
    name: "products",
    description: "stok/hizmet kartları; kind COMMERCIAL_GOOD/RAW_MATERIAL/FINISHED_GOOD/SERVICE",
    columns: [
      "id",
      "code",
      "name",
      "kind",
      "unit",
      "purchase_price",
      "sale_price",
      "vat_rate",
      "currency",
      "stock_quantity",
      "critical_level",
      "is_active",
    ],
  },
  {
    name: "invoices",
    description:
      "faturalar; type SALES/PURCHASE/SALES_RETURN/PURCHASE_RETURN; status DRAFT/POSTED/PARTIAL_PAID/PAID/CANCELLED; tutarlar fatura dövizinde",
    columns: [
      "id",
      "invoice_number",
      "type",
      "counterparty_id",
      "issue_date",
      "due_date",
      "currency",
      "exchange_rate",
      "subtotal",
      "discount_total",
      "vat_total",
      "withholding_total",
      "grand_total",
      "payable_total",
      "paid_amount",
      "status",
    ],
  },
  {
    name: "invoice_items",
    description: "fatura satırları",
    columns: [
      "id",
      "invoice_id",
      "product_id",
      "description",
      "quantity",
      "unit_price",
      "discount_rate",
      "vat_rate",
      "net_amount",
      "vat_amount",
      "line_total",
    ],
    parent: { table: "invoices", foreignKey: "invoice_id" },
  },
  {
    name: "financial_transactions",
    description:
      "kasa/banka/cari hareketleri; type COLLECTION/PAYMENT/CASH_IN/CASH_OUT/BANK_IN/BANK_OUT/TRANSFER/EXPENSE; method CASH/EFT_WIRE/CREDIT_CARD/CHEQUE; is_reversed=true olanlar iptal",
    columns: [
      "id",
      "type",
      "method",
      "amount",
      "currency",
      "exchange_rate",
      "cash_register_id",
      "bank_account_id",
      "counterparty_id",
      "invoice_id",
      "description",
      "transaction_date",
      "is_reversed",
    ],
  },
  {
    name: "cash_registers",
    description: "kasalar",
    columns: ["id", "name", "currency", "balance", "is_active"],
  },
  {
    name: "bank_accounts",
    description: "banka hesapları",
    columns: ["id", "bank_name", "branch", "currency", "balance", "is_active"],
  },
  {
    name: "cheques",
    description:
      "çekler; direction PORTFOLIO (alınan)/GIVEN (verilen); status IN_PORTFOLIO/ENDORSED/COLLECTED/BOUNCED/PAID",
    columns: [
      "id",
      "direction",
      "cheque_number",
      "bank_name",
      "due_date",
      "amount",
      "currency",
      "status",
      "counterparty_id",
    ],
  },
  {
    name: "expenses",
    description: "giderler",
    columns: ["id", "category_id", "title", "amount", "currency", "expense_date", "payment_method"],
  },
  {
    name: "expense_categories",
    description: "gider kategorileri",
    columns: ["id", "name", "code"],
  },
  {
    name: "stock_movements",
    description:
      "stok hareketleri; type OPENING/PURCHASE/SALE/RETURN_IN/RETURN_OUT/COUNT_ADJUSTMENT/PRODUCTION_CONSUME/PRODUCTION_OUTPUT; quantity işaretli (+ giriş, − çıkış)",
    columns: ["id", "product_id", "type", "quantity", "unit_cost", "reference_type", "movement_date"],
  },
  {
    name: "vehicles",
    description: "araçlar",
    columns: [
      "id",
      "plate",
      "brand_model",
      "year",
      "current_km",
      "traffic_insurance_due",
      "kasko_due",
      "inspection_due",
    ],
  },
  {
    name: "employees",
    description: "personel (maaş bilgisi içerir)",
    columns: ["id", "first_name", "last_name", "title", "hire_date", "net_salary", "leave_balance_days", "is_active"],
    permission: "hr:manage",
  },
];

/** Kullanıcının izinlerine göre AI'ın görebileceği tablolar */
export function sandboxTablesFor(permissions: readonly string[]): SandboxTable[] {
  return SANDBOX_TABLES.filter((t) => !t.permission || hasPermission(permissions, t.permission));
}

/** Dil modeline verilen şema özeti (firma filtresi otomatik olduğu için tenant_id yazılmaz) */
export function sandboxSchemaSummary(tables: SandboxTable[]): string {
  return tables.map((t) => `- ${t.name} (${t.columns.join(", ")}) — ${t.description}`).join("\n");
}

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
const TENANT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Görünüm tanımı. Tanımlayıcılar sabit katalogdan gelir; yine de doğrulanır. */
export function buildViewSql(table: SandboxTable, tenantId: string): string {
  if (!TENANT_ID.test(tenantId)) throw new Error("Geçersiz firma kimliği.");
  for (const id of [table.name, ...table.columns, table.parent?.table, table.parent?.foreignKey]) {
    if (id !== undefined && !IDENTIFIER.test(id)) throw new Error(`Geçersiz tanımlayıcı: ${id}`);
  }
  const cols = table.columns.map((c) => `t.${c}`).join(", ");
  const source = table.parent
    ? `public.${table.name} t JOIN public.${table.parent.table} p ON p.id = t.${table.parent.foreignKey} WHERE p.tenant_id = '${tenantId}'`
    : `public.${table.name} t WHERE t.tenant_id = '${tenantId}'`;
  return `CREATE TEMP VIEW ${table.name} AS SELECT ${cols} FROM ${source}`;
}

const globalForSandbox = globalThis as unknown as {
  aiSandboxPool?: Pool;
  aiSandboxReady?: { at: number; ok: boolean };
};

function pool(): Pool {
  globalForSandbox.aiSandboxPool ??= new Pool({
    connectionString: env.DATABASE_URL,
    max: 3,
    idleTimeoutMillis: 30_000,
  });
  return globalForSandbox.aiSandboxPool;
}

/** Sandbox fonksiyonu kurulu ve uygulama rolü kullanabiliyor mu? (5 dk önbellek) */
export async function isSandboxAvailable(): Promise<boolean> {
  const cached = globalForSandbox.aiSandboxReady;
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.ok;
  let ok = false;
  try {
    const res = await pool().query<{ ok: boolean }>(
      // Uygulama rolünün okuyucu role üye olması GEREKMEZ (fonksiyon SECURITY DEFINER); yalnız şema ve fonksiyon
      // yetkisi ve geçici görünüm açabilme (TEMP) gerekir. Sunucuda migration ile çalışma rolleri ayrıdır.
      `SELECT to_regprocedure('ai_sandbox.run_query(text,integer)') IS NOT NULL
          AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)
          AND has_schema_privilege(current_user, 'ai_sandbox', 'USAGE')
          AND has_function_privilege(current_user, 'ai_sandbox.run_query(text,integer)', 'EXECUTE')
          AND has_database_privilege(current_user, current_database(), 'TEMP') AS ok`,
      [AI_READER_ROLE],
    );
    ok = res.rows[0]?.ok === true;
  } catch {
    ok = false;
  }
  globalForSandbox.aiSandboxReady = { at: Date.now(), ok };
  return ok;
}

export class SandboxQueryError extends Error {}

export interface SandboxResult {
  columns: string[];
  rows: Record<string, unknown>[];
}

/**
 * Sorguyu firma görünümleri üzerinde yetkisiz rolle çalıştırır. Transaction her durumda geri alınır;
 * bağlantıda hata olursa havuzdan atılır.
 */
export async function runSandboxQuery(input: {
  tenantId: string;
  sql: string;
  tables: SandboxTable[];
  maxRows?: number;
}): Promise<SandboxResult> {
  const client = await pool().connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = 5000");
    await client.query("SET LOCAL lock_timeout = 1000");
    for (const table of input.tables) {
      await client.query(buildViewSql(table, input.tenantId));
    }
    await client.query(
      `GRANT SELECT ON ${input.tables.map((t) => `pg_temp.${t.name}`).join(", ")} TO ${AI_READER_ROLE}`,
    );
    await client.query("SET LOCAL transaction_read_only = on");

    let res: { rows: { row: Record<string, unknown> }[] };
    try {
      res = await client.query<{ row: Record<string, unknown> }>("SELECT ai_sandbox.run_query($1, $2) AS row", [
        input.sql,
        input.maxRows ?? MAX_ROWS,
      ]);
    } catch (err) {
      // Sorgu hatası (sözdizimi, yetki, zaman aşımı) kullanıcıya anlaşılır biçimde döner; bağlantı sağlamdır.
      throw new SandboxQueryError(err instanceof Error ? err.message : "Sorgu çalıştırılamadı.");
    }
    const rows = res.rows.map((r) => r.row);
    return { columns: rows.length > 0 ? Object.keys(rows[0] ?? {}) : [], rows };
  } catch (err) {
    if (!(err instanceof SandboxQueryError)) broken = err instanceof Error ? err : new Error(String(err));
    throw err;
  } finally {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      broken ??= rollbackErr instanceof Error ? rollbackErr : new Error(String(rollbackErr));
    }
    client.release(broken);
  }
}

import "dotenv/config";

import { Pool } from "pg";

/**
 * Test yardımcıları için doğrudan veritabanı erişimi: e-posta doğrulamasını (bağlantıya tıklamanın yerine)
 * işaretlemek ve testin oluşturduğu firma/kullanıcıyı temizlemek. Yalnız test ortamında kullanılır.
 */
let pool: Pool | null = null;

function db(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("E2E için DATABASE_URL gerekli.");
  pool ??= new Pool({ connectionString: url, max: 2 });
  return pool;
}

export async function markEmailVerified(email: string) {
  await db().query('UPDATE "user" SET email_verified = true WHERE email = $1', [email]);
}

export async function cleanupUser(email: string) {
  const res = await db().query<{ tenant_id: string | null }>('SELECT tenant_id FROM "user" WHERE email = $1', [email]);
  const tenantId = res.rows[0]?.tenant_id;
  await db().query('DELETE FROM "user" WHERE email = $1', [email]);
  if (tenantId) await db().query("DELETE FROM tenants WHERE id = $1", [tenantId]);
}

export async function closeDb() {
  await pool?.end();
  pool = null;
}

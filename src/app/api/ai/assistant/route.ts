import { NextResponse } from "next/server";

import { Pool } from "pg";
import { z } from "zod";

import { generateTenantReadOnlySql, validateReadOnlyTenantSql } from "@/lib/ai/read-only-sql";
import { env } from "@/lib/env";
import { getSessionContext } from "@/lib/tenant-context";

const requestSchema = z.object({
  question: z.string().min(2, "Lütfen en az 2 karakterlik bir soru giriniz.").max(500),
});

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext();
    if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
      return NextResponse.json(
        {
          error: "Canlı AI işletme analizi için veritabanı bağlantısı ve oturum gereklidir.",
        },
        { status: 401 },
      );
    }

    const body = (await req.json()) as unknown;
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz soru." }, { status: 400 });
    }

    const generated = await generateTenantReadOnlySql(parsed.data.question);
    const validation = validateReadOnlyTenantSql(generated.sql);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 403 });
    }

    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const client = await pool.connect();

    try {
      await client.query("BEGIN TRANSACTION READ ONLY");
      const result = await client.query(validation.sql, [ctx.tenant.id]);
      await client.query("COMMIT");

      const columns = result.fields.map((f) => f.name);
      const rows = result.rows.map((row) =>
        columns.map((col) => {
          const val = (row as Record<string, unknown>)[col];
          if (val instanceof Date) return new Intl.DateTimeFormat("tr-TR").format(val);
          if (val === null || val === undefined) return "—";
          return String(val);
        }),
      );

      return NextResponse.json({
        explanation: generated.explanation,
        columns,
        rows,
      });
    } finally {
      client.release();
      await pool.end();
    }
  } catch (error) {
    console.error("AI Assistant error:", error);
    return NextResponse.json({ error: "Sorgu çalıştırılırken bir hata oluştu." }, { status: 500 });
  }
}

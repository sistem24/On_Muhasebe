import { NextResponse } from "next/server";

import { z } from "zod";

import { buildFallbackSql, validateReadOnlyTenantSql } from "@/lib/ai/read-only-sql";
import { prisma } from "@/lib/prisma";
import { requireApiTenantContext } from "@/lib/tenant-context";

const requestSchema = z.object({
  question: z.string().trim().min(3, "Lütfen en az 3 karakterlik bir soru yazın.").max(500),
});

/**
 * İşletme asistanı. Güvenlik gereği yalnızca önceden yazılmış, `tenant_id = $1` ile filtrelenen sorgu
 * kataloğundan (buildFallbackSql) seçim yapılır. Dil modelinin ürettiği serbest SQL çalıştırılmaz:
 * metin tabanlı doğrulama, `OR 1=1` gibi ifadelerle firma izolasyonunun aşılmasını güvenilir biçimde engelleyemez.
 * Serbest sorgu ancak veritabanı düzeyinde satır güvenliği (RLS) kurulduktan sonra açılmalıdır.
 */
export async function POST(req: Request) {
  const guard = await requireApiTenantContext("report:read");
  if (!guard.ok) return guard.response;
  const tenantId = guard.ctx.tenant.id;

  try {
    const parsed = requestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz soru." }, { status: 400 });
    }

    const selected = buildFallbackSql(parsed.data.question);
    const validation = validateReadOnlyTenantSql(selected.sql);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 403 });
    }

    const records = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = 5000");
      return tx.$queryRawUnsafe<Record<string, unknown>[]>(validation.sql, tenantId);
    });

    const columns = records.length > 0 ? Object.keys(records[0] ?? {}) : [];
    const rows = records.map((row) =>
      columns.map((col) => {
        const val = row[col];
        if (val instanceof Date) return new Intl.DateTimeFormat("tr-TR").format(val);
        if (val === null || val === undefined) return "—";
        return String(val);
      }),
    );

    return NextResponse.json({ explanation: selected.explanation, columns, rows });
  } catch (error) {
    console.error("AI Assistant error:", error);
    return NextResponse.json({ error: "Sorgu çalıştırılırken bir hata oluştu." }, { status: 500 });
  }
}

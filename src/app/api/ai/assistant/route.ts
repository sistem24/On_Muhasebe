import { NextResponse } from "next/server";

import { z } from "zod";

import { buildFallbackSql, generateSandboxSql, validateSandboxSql } from "@/lib/ai/read-only-sql";
import {
  isSandboxAvailable,
  runSandboxQuery,
  SandboxQueryError,
  sandboxSchemaSummary,
  sandboxTablesFor,
} from "@/lib/ai/sandbox";
import { readJsonBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { hasPermission } from "@/lib/rbac";
import { requireApiTenantContext } from "@/lib/tenant-context";

const requestSchema = z.object({
  question: z.string().trim().min(3, "Lütfen en az 3 karakterlik bir soru yazın.").max(500),
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+)?$/;
const dateFormat = new Intl.DateTimeFormat("tr-TR");
const numberFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 4 });

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (val instanceof Date) return dateFormat.format(val);
  if (typeof val === "number") return numberFormat.format(val);
  if (typeof val === "boolean") return val ? "Evet" : "Hayır";
  if (typeof val === "string" && ISO_DATE.test(val)) {
    const d = new Date(val.length === 10 ? `${val}T00:00:00` : val);
    return Number.isNaN(d.getTime()) ? val : dateFormat.format(d);
  }
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function tableResponse(
  explanation: string,
  mode: "ai" | "catalog",
  columns: string[],
  records: Record<string, unknown>[],
) {
  const rows = records.map((row) => columns.map((col) => formatCell(row[col])));
  return NextResponse.json({ explanation, mode, columns, rows });
}

/**
 * İşletme asistanı.
 * - Gemini anahtarı ve veritabanı sandbox'ı (bkz. src/lib/ai/sandbox.ts) varsa soru serbest SQL'e çevrilir ve
 *   yalnız firmanın satırlarını gören yetkisiz rolle, salt-okunur ve geri alınan bir transaction'da çalışır.
 * - Aksi hâlde (ya da üretilen sorgu çalışmazsa) güvenilir hazır sorgu kataloğu kullanılır.
 */
export async function POST(req: Request) {
  const guard = await requireApiTenantContext("report:read");
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const limited = rateLimitResponse(RATE_LIMITS.ai, ctx.user.id);
  if (limited) return limited;

  const body = await readJsonBody(req, 16 * 1024);
  if (!body.ok) return body.response;
  const parsed = requestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz soru." }, { status: 400 });
  }
  const question = parsed.data.question;
  const tenantId = ctx.tenant.id;
  let fallbackNote = "";

  try {
    if (await isSandboxAvailable()) {
      const tables = sandboxTablesFor(ctx.permissions);
      const generated = await generateSandboxSql(question, sandboxSchemaSummary(tables));
      if (generated) {
        const validation = validateSandboxSql(generated.sql);
        if (validation.ok) {
          try {
            const result = await runSandboxQuery({ tenantId, sql: validation.sql, tables });
            return tableResponse(generated.explanation, "ai", result.columns, result.rows);
          } catch (err) {
            if (!(err instanceof SandboxQueryError)) throw err;
            console.warn("AI sandbox sorgusu çalışmadı:", err.message);
            fallbackNote = " (Asistanın ürettiği sorgu çalıştırılamadı; hazır rapor gösteriliyor.)";
          }
        } else {
          fallbackNote = " (Asistanın ürettiği sorgu güvenlik denetiminden geçmedi; hazır rapor gösteriliyor.)";
        }
      }
    }

    const selected = buildFallbackSql(question, { canSeePayroll: hasPermission(ctx.permissions, "hr:manage") });
    const records = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = 5000");
      return tx.$queryRawUnsafe<Record<string, unknown>[]>(selected.sql, tenantId);
    });
    const columns = records.length > 0 ? Object.keys(records[0] ?? {}) : [];
    return tableResponse(`${selected.explanation}${fallbackNote}`, "catalog", columns, records);
  } catch (error) {
    console.error("AI Assistant error:", error);
    return NextResponse.json({ error: "Sorgu çalıştırılırken bir hata oluştu." }, { status: 500 });
  }
}

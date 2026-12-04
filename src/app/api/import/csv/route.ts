import { NextResponse } from "next/server";

import { z } from "zod";

import { AuditAction, type CounterpartyType, type ProductKind } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { readJsonBody } from "@/lib/http";
import {
  type CounterpartyRow,
  CSV_MAX_BYTES,
  CSV_MAX_ROWS,
  dataRowsOf,
  type ProductRow,
  parseCounterpartyRow,
  parseCsv,
  parseProductRow,
  type RowError,
} from "@/lib/import/csv";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { requireApiTenantContext } from "@/lib/tenant-context";

const importSchema = z.object({
  target: z.enum(["counterparties", "products"]),
  csvText: z
    .string()
    .min(3, "CSV içeriği boş olamaz.")
    .max(CSV_MAX_BYTES, `CSV en fazla ${CSV_MAX_BYTES / 1024} KB olabilir.`),
});

/**
 * Cari ya da stok kartlarını CSV'den içe aktarır. Hepsi ya da hiçbiri: tek bir satır hatalıysa hiçbir kayıt
 * yazılmaz ve satır numaralı hata listesi döner. Var olan kartta kod eşleşirse yalnız ad/iletişim (cari) ya da
 * ad/birim/fiyat (stok) güncellenir; kart türü ve bakiye/stok değiştirilmez, fiyat değişimi geçmişe yazılır.
 */
export async function POST(req: Request) {
  const guard = await requireApiTenantContext("settings:manage");
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const limited = rateLimitResponse(RATE_LIMITS.import, ctx.user.id);
  if (limited) return limited;

  const body = await readJsonBody(req, CSV_MAX_BYTES + 4096);
  if (!body.ok) return body.response;
  const parsed = importSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz veri." }, { status: 400 });
  }

  const rows = dataRowsOf(parseCsv(parsed.data.csvText));
  if (rows.length === 0) {
    return NextResponse.json({ error: "İçe aktarılacak satır bulunamadı." }, { status: 400 });
  }
  if (rows.length > CSV_MAX_ROWS) {
    return NextResponse.json(
      { error: `Tek seferde en fazla ${CSV_MAX_ROWS.toLocaleString("tr-TR")} satır içe aktarılabilir.` },
      { status: 400 },
    );
  }

  const errors: RowError[] = [];
  const seenCodes = new Set<string>();
  const counterpartyRows: CounterpartyRow[] = [];
  const productRows: ProductRow[] = [];
  for (const { line, cells } of rows) {
    const result = parsed.data.target === "counterparties" ? parseCounterpartyRow(cells) : parseProductRow(cells);
    if (!result.success) {
      errors.push({ line, message: result.error.issues[0]?.message ?? "Geçersiz satır." });
      continue;
    }
    if (seenCodes.has(result.data.code)) {
      errors.push({ line, message: `${result.data.code} kodu dosyada birden fazla kez geçiyor.` });
      continue;
    }
    seenCodes.add(result.data.code);
    if (parsed.data.target === "counterparties") counterpartyRows.push(result.data as CounterpartyRow);
    else productRows.push(result.data as ProductRow);
  }

  if (errors.length > 0) {
    return NextResponse.json(
      {
        error: `${errors.length} satırda hata var; hiçbir kayıt aktarılmadı.`,
        errors: errors.slice(0, 20),
      },
      { status: 422 },
    );
  }

  const tenantId = ctx.tenant.id;
  const userId = ctx.user.id;

  try {
    const summary = await prisma.$transaction(
      async (tx) => {
        let created = 0;
        let updated = 0;

        if (parsed.data.target === "counterparties") {
          const existing = await tx.counterparty.findMany({
            where: { tenantId, code: { in: counterpartyRows.map((r) => r.code) } },
            select: { id: true, code: true },
          });
          const byCode = new Map(existing.map((c) => [c.code, c.id]));
          for (const row of counterpartyRows) {
            const id = byCode.get(row.code);
            if (id) {
              await tx.counterparty.update({
                where: { id, tenantId },
                data: { name: row.name, email: row.email, phone: row.phone },
              });
              updated++;
            } else {
              await tx.counterparty.create({
                data: {
                  tenantId,
                  code: row.code,
                  name: row.name,
                  type: row.type as CounterpartyType,
                  email: row.email,
                  phone: row.phone,
                },
              });
              created++;
            }
          }
        } else {
          const existing = await tx.product.findMany({
            where: { tenantId, code: { in: productRows.map((r) => r.code) } },
            select: { id: true, code: true, purchasePrice: true, salePrice: true },
          });
          const byCode = new Map(existing.map((p) => [p.code, p]));
          for (const row of productRows) {
            const current = byCode.get(row.code);
            if (current) {
              const priceChanged =
                !current.purchasePrice.equals(row.purchasePrice) || !current.salePrice.equals(row.salePrice);
              if (priceChanged) {
                await tx.productPriceHistory.create({
                  data: {
                    tenantId,
                    productId: current.id,
                    oldPurchasePrice: current.purchasePrice,
                    newPurchasePrice: row.purchasePrice,
                    oldSalePrice: current.salePrice,
                    newSalePrice: row.salePrice,
                    changedById: userId,
                  },
                });
              }
              await tx.product.update({
                where: { id: current.id, tenantId },
                data: {
                  name: row.name,
                  unit: row.unit,
                  purchasePrice: row.purchasePrice,
                  salePrice: row.salePrice,
                },
              });
              updated++;
            } else {
              await tx.product.create({
                data: {
                  tenantId,
                  code: row.code,
                  name: row.name,
                  kind: row.kind as ProductKind,
                  unit: row.unit,
                  purchasePrice: row.purchasePrice,
                  salePrice: row.salePrice,
                },
              });
              created++;
            }
          }
        }

        await writeAuditLogTx(tx, {
          tenantId,
          userId,
          module: "import",
          action: AuditAction.CREATE,
          recordId: parsed.data.target,
          summary: `CSV içe aktarma (${parsed.data.target === "counterparties" ? "cari" : "stok"}): ${created} yeni, ${updated} güncellendi`,
        });
        return { created, updated };
      },
      { timeout: 30_000 },
    );

    return NextResponse.json({ ok: true, importedCount: summary.created + summary.updated, ...summary });
  } catch (error) {
    console.error("CSV import error:", error);
    return NextResponse.json({ error: "CSV içe aktarma başarısız oldu." }, { status: 500 });
  }
}

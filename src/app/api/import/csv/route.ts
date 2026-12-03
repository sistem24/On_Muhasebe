import { NextResponse } from "next/server";

import { z } from "zod";

import { AuditAction, CounterpartyType, ProductKind } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { getSessionContext } from "@/lib/tenant-context";

const importSchema = z.object({
  target: z.enum(["counterparties", "products"]),
  csvText: z.string().min(3, "CSV içeriği boş olamaz."),
});

function parseCsvLines(csvText: string): string[][] {
  return csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(/[;,]/).map((cell) => cell.trim().replace(/^"|"$/g, "")));
}

function parseNumericCell(value?: string): number {
  const num = Number(value ?? "0");
  return Number.isFinite(num) ? num : 0;
}

function nonEmptyOrNull(value?: string): string | null {
  return value && value.length > 0 ? value : null;
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext();
    if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant || !ctx.user) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 });
    }
    if (!hasPermission(ctx.permissions, "settings:manage")) {
      return NextResponse.json({ error: "Veri içe aktarma yetkiniz yok." }, { status: 403 });
    }

    const body = (await req.json()) as unknown;
    const parsed = importSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz veri." }, { status: 400 });
    }

    const rows = parseCsvLines(parsed.data.csvText);
    const dataRows = rows.length > 1 && rows[0][0].toLowerCase().includes("kod") ? rows.slice(1) : rows;
    if (dataRows.length === 0) {
      return NextResponse.json({ error: "İçe aktarılacak satır bulunamadı." }, { status: 400 });
    }

    const tenantId = ctx.tenant.id;
    const userId = ctx.user.id;
    let importedCount = 0;

    await prisma.$transaction(async (tx) => {
      if (parsed.data.target === "counterparties") {
        for (const cols of dataRows) {
          const [code, name, typeRaw, email, phone] = cols;
          if (!code || !name) continue;
          const type =
            typeRaw === "SUPPLIER" || typeRaw === "BOTH" ? (typeRaw as CounterpartyType) : CounterpartyType.CUSTOMER;
          const cleanEmail = nonEmptyOrNull(email);
          const cleanPhone = nonEmptyOrNull(phone);
          await tx.counterparty.upsert({
            where: { tenantId_code: { tenantId, code: code.toUpperCase() } },
            update: { name, type, email: cleanEmail, phone: cleanPhone },
            create: { tenantId, code: code.toUpperCase(), name, type, email: cleanEmail, phone: cleanPhone },
          });
          importedCount++;
        }
      } else {
        for (const cols of dataRows) {
          const [code, name, kindRaw, unit, purchaseStr, saleStr] = cols;
          if (!code || !name) continue;
          const kind =
            kindRaw === "RAW_MATERIAL" || kindRaw === "FINISHED_GOOD" || kindRaw === "SERVICE"
              ? (kindRaw as ProductKind)
              : ProductKind.COMMERCIAL_GOOD;
          const cleanUnit = nonEmptyOrNull(unit) ?? "Adet";
          const purchasePrice = parseNumericCell(purchaseStr);
          const salePrice = parseNumericCell(saleStr);
          await tx.product.upsert({
            where: { tenantId_code: { tenantId, code: code.toUpperCase() } },
            update: {
              name,
              kind,
              unit: cleanUnit,
              purchasePrice,
              salePrice,
            },
            create: {
              tenantId,
              code: code.toUpperCase(),
              name,
              kind,
              unit: cleanUnit,
              purchasePrice,
              salePrice,
            },
          });
          importedCount++;
        }
      }

      await writeAuditLogTx(tx, {
        tenantId,
        userId,
        module: "import",
        action: AuditAction.CREATE,
        recordId: parsed.data.target,
        summary: `CSV toplu içe aktarma tamamlandı (${parsed.data.target}: ${importedCount} kayıt)`,
      });
    });

    return NextResponse.json({ ok: true, importedCount });
  } catch (error) {
    console.error("CSV import error:", error);
    return NextResponse.json({ error: "CSV içe aktarma başarısız oldu." }, { status: 500 });
  }
}

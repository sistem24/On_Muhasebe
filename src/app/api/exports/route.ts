import { NextResponse } from "next/server";

import { z } from "zod";

import { generateExcelBuffer } from "@/lib/exports/excel-generator";
import { generateTablePdfBuffer } from "@/lib/exports/pdf-generator";
import { generateExecutivePptxBuffer } from "@/lib/exports/pptx-generator";
import { readJsonBody } from "@/lib/http";
import { RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { attachmentDisposition, requireApiTenantContext } from "@/lib/tenant-context";

const text = (max: number) => z.string().max(max);

const tableBaseSchema = z.object({
  title: text(160).min(1),
  subtitle: text(300).optional(),
  fileName: text(120).optional(),
  orientation: z.enum(["portrait", "landscape"]).optional(),
  paperSize: z.enum(["a4", "a5", "letter"]).optional(),
  themeKey: text(40).optional(),
  columns: z.array(text(120)).min(1).max(40),
  rows: z.array(z.array(text(500)).max(40)).max(5000),
  summaryLines: z
    .array(z.object({ label: text(120), value: text(200) }))
    .max(20)
    .optional(),
});

const pdfExportSchema = tableBaseSchema.extend({
  format: z.literal("pdf"),
});

const xlsxExportSchema = tableBaseSchema.extend({
  format: z.literal("xlsx"),
});

const pptxExportSchema = z.object({
  format: z.literal("pptx"),
  periodLabel: text(120).min(1),
  themeKey: text(40).optional(),
  kpis: z.array(z.object({ label: text(120), value: text(120) })).max(12),
  slides: z
    .array(
      z.object({
        title: text(160),
        subtitle: text(300),
        metricValue: text(120),
        previousValue: text(120),
        comparison: z
          .array(
            z.object({
              period: text(60),
              current: z.number().finite(),
              previous: z.number().finite(),
            }),
          )
          .max(36),
      }),
    )
    .max(20),
});

const exportSchema = z.discriminatedUnion("format", [pdfExportSchema, xlsxExportSchema, pptxExportSchema]);

export async function POST(req: Request) {
  const guard = await requireApiTenantContext("report:read");
  if (!guard.ok) return guard.response;
  const companyName = guard.ctx.tenant.name;
  const defaultTheme = guard.ctx.tenant.defaultTheme;
  const limited = rateLimitResponse(RATE_LIMITS.export, guard.ctx.user.id);
  if (limited) return limited;

  try {
    const body = await readJsonBody(req, 4 * 1024 * 1024);
    if (!body.ok) return body.response;
    const parsed = exportSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz dışa aktarma isteği." }, { status: 400 });
    }

    const payload = parsed.data;
    const themeKey = payload.themeKey ?? defaultTheme;

    if (payload.format === "pdf") {
      const pdfBuffer = generateTablePdfBuffer({
        title: payload.title,
        subtitle: payload.subtitle,
        companyName,
        themeKey,
        orientation: payload.orientation,
        paperSize: payload.paperSize,
        columns: payload.columns,
        rows: payload.rows,
        summaryLines: payload.summaryLines,
      });

      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": attachmentDisposition(payload.fileName, "pdf"),
        },
      });
    }

    if (payload.format === "xlsx") {
      const xlsxBuffer = await generateExcelBuffer({
        sheetName: payload.title,
        title: payload.title,
        companyName,
        themeKey,
        columns: payload.columns,
        rows: payload.rows,
      });

      return new NextResponse(new Uint8Array(xlsxBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": attachmentDisposition(payload.fileName, "xlsx"),
        },
      });
    }

    const pptxBuffer = await generateExecutivePptxBuffer({
      companyName,
      periodLabel: payload.periodLabel,
      themeKey,
      kpis: payload.kpis,
      slides: payload.slides,
    });

    return new NextResponse(new Uint8Array(pptxBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": attachmentDisposition("firmanin-nabzi-sunum", "pptx"),
      },
    });
  } catch (error) {
    console.error("Export generation error:", error);
    return NextResponse.json({ error: "Dosya üretimi sırasında hata oluştu." }, { status: 500 });
  }
}

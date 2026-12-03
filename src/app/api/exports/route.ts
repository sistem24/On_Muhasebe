import { NextResponse } from "next/server";

import { z } from "zod";

import { generateExcelBuffer } from "@/lib/exports/excel-generator";
import { generateTablePdfBuffer } from "@/lib/exports/pdf-generator";
import { generateExecutivePptxBuffer } from "@/lib/exports/pptx-generator";
import { attachmentDisposition, requireApiTenantContext } from "@/lib/tenant-context";

const tableBaseSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  fileName: z.string().optional(),
  orientation: z.enum(["portrait", "landscape"]).optional(),
  paperSize: z.enum(["a4", "a5", "letter"]).optional(),
  themeKey: z.string().optional(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())),
  summaryLines: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
});

const pdfExportSchema = tableBaseSchema.extend({
  format: z.literal("pdf"),
});

const xlsxExportSchema = tableBaseSchema.extend({
  format: z.literal("xlsx"),
});

const pptxExportSchema = z.object({
  format: z.literal("pptx"),
  periodLabel: z.string().min(1),
  themeKey: z.string().optional(),
  kpis: z.array(z.object({ label: z.string(), value: z.string() })),
  slides: z.array(
    z.object({
      title: z.string(),
      subtitle: z.string(),
      metricValue: z.string(),
      previousValue: z.string(),
      comparison: z.array(
        z.object({
          period: z.string(),
          current: z.number(),
          previous: z.number(),
        }),
      ),
    }),
  ),
});

const exportSchema = z.discriminatedUnion("format", [pdfExportSchema, xlsxExportSchema, pptxExportSchema]);

export async function POST(req: Request) {
  const guard = await requireApiTenantContext("report:read");
  if (!guard.ok) return guard.response;
  const companyName = guard.ctx.tenant.name;
  const defaultTheme = guard.ctx.tenant.defaultTheme;

  try {
    const json = (await req.json()) as unknown;
    const parsed = exportSchema.safeParse(json);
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

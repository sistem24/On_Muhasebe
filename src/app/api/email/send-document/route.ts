import { NextResponse } from "next/server";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { sendDocumentEmail } from "@/lib/email/mailer";
import { escapeHtml } from "@/lib/email/templates";
import { generateTablePdfBuffer } from "@/lib/exports/pdf-generator";
import { readJsonBody } from "@/lib/http";
import { RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { requireApiTenantContext } from "@/lib/tenant-context";

const emailDocSchema = z.object({
  to: z.email("Geçerli bir alıcı e-posta adresi giriniz."),
  subject: z.string().trim().min(2, "Konu başlığı zorunludur.").max(160),
  message: z.string().max(2000).optional(),
  title: z.string().min(1).max(160),
  fileName: z.string().max(120).optional(),
  orientation: z.enum(["portrait", "landscape"]).optional(),
  paperSize: z.enum(["a4", "a5", "letter"]).optional(),
  themeKey: z.string().max(40).optional(),
  columns: z.array(z.string().max(120)).min(1).max(40),
  rows: z.array(z.array(z.string().max(500)).max(40)).max(2000),
});

/** Firma kullanıcısının oluşturduğu tablo/raporu PDF eki olarak e-postayla gönderir (yalnız oturumlu kullanıcı). */
export async function POST(req: Request) {
  const guard = await requireApiTenantContext("report:read");
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const limited = rateLimitResponse(RATE_LIMITS.mail, ctx.user.id);
  if (limited) return limited;

  try {
    const body = await readJsonBody(req, 4 * 1024 * 1024);
    if (!body.ok) return body.response;
    const parsed = emailDocSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Geçersiz e-posta verisi." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const pdfBuffer = generateTablePdfBuffer({
      title: d.title,
      companyName: ctx.tenant.name,
      themeKey: d.themeKey ?? ctx.tenant.defaultTheme,
      orientation: d.orientation,
      paperSize: d.paperSize,
      columns: d.columns,
      rows: d.rows,
    });

    const safeFileName = (d.fileName ?? "belge").replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 80) || "belge";
    const attachmentName = `${safeFileName}.pdf`;
    const message = d.message ?? "Ekte ilgili muhasebe belgeniz yer almaktadır.";
    const mailRes = await sendDocumentEmail({
      to: d.to,
      subject: d.subject,
      html: `<p>${escapeHtml(message)}</p><p><strong>${escapeHtml(ctx.tenant.name)}</strong></p>`,
      attachmentName,
      attachmentBuffer: pdfBuffer,
    });

    if (!mailRes.ok) {
      return NextResponse.json({ error: mailRes.error }, { status: 400 });
    }

    await writeAuditLog({
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "email",
      action: AuditAction.CREATE,
      recordId: attachmentName,
      summary: `${d.to} adresine PDF ekli belge gönderildi: ${d.subject}`,
    });

    return NextResponse.json({ ok: true, provider: mailRes.provider });
  } catch (error) {
    console.error("Send document email error:", error);
    return NextResponse.json({ error: "E-posta gönderilemedi." }, { status: 500 });
  }
}

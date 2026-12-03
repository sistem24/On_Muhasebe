import { NextResponse } from "next/server";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { sendDocumentEmail } from "@/lib/email/mailer";
import { generateTablePdfBuffer } from "@/lib/exports/pdf-generator";
import { getSessionContext } from "@/lib/tenant-context";

const emailDocSchema = z.object({
  to: z.string().email("Geçerli bir alıcı e-posta adresi giriniz."),
  subject: z.string().min(2, "Konu başlığı zorunludur."),
  message: z.string().optional(),
  title: z.string().min(1),
  fileName: z.string().optional(),
  orientation: z.enum(["portrait", "landscape"]).optional(),
  paperSize: z.enum(["a4", "a5", "letter"]).optional(),
  themeKey: z.string().optional(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())),
});

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext();
    const companyName = ctx.tenant?.name ?? "Demo KOBİ A.Ş.";
    const defaultTheme = ctx.tenant?.defaultTheme ?? "bst-fusion";

    const json = (await req.json()) as unknown;
    const parsed = emailDocSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Geçersiz e-posta verisi." },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const pdfBuffer = generateTablePdfBuffer({
      title: d.title,
      companyName,
      themeKey: d.themeKey ?? defaultTheme,
      orientation: d.orientation,
      paperSize: d.paperSize,
      columns: d.columns,
      rows: d.rows,
    });

    const attachmentName = `${d.fileName ?? "belge"}.pdf`;
    const mailRes = await sendDocumentEmail({
      to: d.to,
      subject: d.subject,
      html: `<p>${d.message ?? "Ekte ilgili muhasebe belgeniz yer almaktadır."}</p><p><strong>${companyName}</strong></p>`,
      attachmentName,
      attachmentBuffer: pdfBuffer,
    });

    if (!mailRes.ok) {
      return NextResponse.json({ error: mailRes.error }, { status: 400 });
    }

    if (ctx.dbReady && ctx.authenticated && ctx.tenant && ctx.user) {
      await writeAuditLog({
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "email",
        action: AuditAction.CREATE,
        recordId: attachmentName,
        summary: `${d.to} adresine PDF ekli belge gönderildi: ${d.subject}`,
      });
    }

    return NextResponse.json({ ok: true, provider: mailRes.provider });
  } catch (error) {
    console.error("Send document email error:", error);
    return NextResponse.json({ error: "E-posta gönderilemedi." }, { status: 500 });
  }
}

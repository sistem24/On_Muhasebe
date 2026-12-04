"use server";

import { z } from "zod";

import { APP_CONFIG } from "@/config/app-config";
import { writeAuditLog } from "@/lib/audit";
import { isMailConfigured, sendMail } from "@/lib/email/mailer";
import { escapeHtml } from "@/lib/email/templates";
import { env } from "@/lib/env";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { requireTenantContext } from "@/lib/tenant-context";

const deletionRequestSchema = z.object({
  reason: z.string().trim().max(1000, "Açıklama en fazla 1000 karakter olabilir.").optional(),
});

/**
 * KVKK m.11 — hesap verilerinin silinmesi talebi. Talep denetim kaydına yazılır ve veri sorumlusu iletişim
 * adresi tanımlıysa e-postayla iletilir. Muhasebe kayıtlarının yasal saklama yükümlülüğü nedeniyle silme
 * otomatik yapılmaz; talep incelenir ve en geç 30 gün içinde yanıtlanır.
 */
export async function requestAccountDeletionAction(input: z.infer<typeof deletionRequestSchema>) {
  const ctx = await requireTenantContext();
  const parsed = deletionRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz talep." };
  }
  if (!checkRateLimit(RATE_LIMITS.privacyRequest, ctx.user.id).allowed) {
    return { ok: false as const, error: "Bugün için yeterli sayıda talep oluşturdunuz; talebiniz incelenecek." };
  }

  const reason = parsed.data.reason || "Belirtilmedi";
  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "auth",
    action: "UPDATE",
    recordId: ctx.user.id,
    summary: `KVKK hesap silme talebi oluşturuldu. Açıklama: ${reason.slice(0, 300)}`,
  });

  let forwarded = false;
  if (env.LEGAL_CONTACT_EMAIL && isMailConfigured()) {
    const lines = [
      `Kullanıcı: ${ctx.user.name} <${ctx.user.email}>`,
      `Kullanıcı kimliği: ${ctx.user.id}`,
      `Firma: ${ctx.tenant.name} (${ctx.tenant.id})`,
      `Tarih: ${new Date().toISOString()}`,
      `Açıklama: ${reason}`,
    ];
    const result = await sendMail({
      to: env.LEGAL_CONTACT_EMAIL,
      subject: `${APP_CONFIG.name} — KVKK hesap silme talebi`,
      html: `<p>Yeni bir KVKK silme talebi alındı. Yasal süre: 30 gün.</p>${lines
        .map((l) => `<p style="margin:0 0 6px">${escapeHtml(l)}</p>`)
        .join("")}`,
      text: ["Yeni bir KVKK silme talebi alındı. Yasal süre: 30 gün.", "", ...lines].join("\n"),
    });
    forwarded = result.ok;
    if (!result.ok) console.error("KVKK talebi e-postası gönderilemedi:", result.error);
  }

  return { ok: true as const, forwarded };
}

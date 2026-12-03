import { APP_CONFIG } from "@/config/app-config";

/** Kullanıcıdan gelen metni e-posta HTML'ine güvenle yerleştirir. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface ActionEmailInput {
  title: string;
  paragraphs: string[];
  actionLabel: string;
  actionUrl: string;
  footnote?: string;
}

/**
 * İşlem e-postası (doğrulama, şifre sıfırlama, davet). Tüm metinler kaçışlanır.
 * tipografi-istisna: e-posta istemcileri CSS değişkenlerini desteklemez; satır içi stil zorunludur.
 */
export function renderActionEmail({ title, paragraphs, actionLabel, actionUrl, footnote }: ActionEmailInput) {
  const safeUrl = escapeHtml(actionUrl);
  const body = paragraphs.map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`).join("");
  const html = `<!doctype html><html lang="tr"><body style="margin:0;background:#f5f5f5;font-family:Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:24px auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:10px;padding:28px;font-size:14px;line-height:20px">
<p style="margin:0 0 20px;font-weight:600">${escapeHtml(APP_CONFIG.name)}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:600">${escapeHtml(title)}</h1>
${body}
<p style="margin:20px 0"><a href="${safeUrl}" style="display:inline-block;background:#171717;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:500">${escapeHtml(actionLabel)}</a></p>
<p style="margin:0 0 8px;color:#737373;font-size:12px;line-height:16px">Düğme çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:<br><span style="word-break:break-all">${safeUrl}</span></p>
${footnote ? `<p style="margin:16px 0 0;color:#737373;font-size:12px;line-height:16px">${escapeHtml(footnote)}</p>` : ""}
</div></body></html>`;
  const text = [title, "", ...paragraphs, "", `${actionLabel}: ${actionUrl}`, footnote ?? ""].join("\n");
  return { html, text };
}

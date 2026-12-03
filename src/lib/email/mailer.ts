import nodemailer from "nodemailer";

import { env } from "@/lib/env";

export interface SendDocumentEmailInput {
  to: string;
  subject: string;
  html: string;
  attachmentName: string;
  attachmentBuffer: Buffer;
}

export async function sendDocumentEmail(
  input: SendDocumentEmailInput,
): Promise<{ ok: true; provider: "resend" | "smtp" } | { ok: false; error: string }> {
  const resendApiKey = env.RESEND_API_KEY;
  const fromAddress = env.MAIL_FROM ?? "OnMuhasebe <noreply@onmuhasebe.local>";

  if (resendApiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          attachments: [
            {
              filename: input.attachmentName,
              content: input.attachmentBuffer.toString("base64"),
            },
          ],
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        return { ok: false, error: `Resend API hatası (${response.status}): ${body}` };
      }
      return { ok: true, provider: "resend" };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Resend gönderim hatası." };
    }
  }

  const smtpHost = env.SMTP_HOST;
  const smtpUser = env.SMTP_USER;
  const smtpPass = env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: { user: smtpUser, pass: smtpPass },
      });

      await transporter.sendMail({
        from: fromAddress,
        to: input.to,
        subject: input.subject,
        html: input.html,
        attachments: [
          {
            filename: input.attachmentName,
            content: input.attachmentBuffer,
            contentType: "application/pdf",
          },
        ],
      });
      return { ok: true, provider: "smtp" };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "SMTP gönderim hatası." };
    }
  }

  return {
    ok: false,
    error: "E-posta servisi yapılandırılmadı. .env içine RESEND_API_KEY veya SMTP_* bilgilerini ekleyiniz.",
  };
}

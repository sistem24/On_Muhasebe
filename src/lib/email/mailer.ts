import nodemailer from "nodemailer";

import { env } from "@/lib/env";

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: MailAttachment[];
}

export type SendMailResult = { ok: true; provider: "resend" | "smtp" | "console" } | { ok: false; error: string };

const DEFAULT_FROM = "OnMuhasebe <noreply@onmuhasebe.local>";

/** Resend ya da SMTP yapılandırılmış mı? (Üretimde e-posta doğrulaması buna bağlıdır.) */
export function isMailConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY || (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS));
}

async function sendWithResend(input: SendMailInput, apiKey: string): Promise<SendMailResult> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.MAIL_FROM ?? DEFAULT_FROM,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    return { ok: false, error: `Resend API hatası (${response.status}): ${body}` };
  }
  return { ok: true, provider: "resend" };
}

async function sendWithSmtp(input: SendMailInput): Promise<SendMailResult> {
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: env.MAIL_FROM ?? DEFAULT_FROM,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    attachments: input.attachments,
  });
  return { ok: true, provider: "smtp" };
}

/**
 * Tek e-posta gönderim noktası. Resend → SMTP sırasıyla dener.
 * Geliştirmede hiçbiri yapılandırılmamışsa e-postayı sunucu konsoluna yazar (bağlantıları test edebilmek için).
 */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  try {
    if (env.RESEND_API_KEY) return await sendWithResend(input, env.RESEND_API_KEY);
    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) return await sendWithSmtp(input);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "E-posta gönderilemedi." };
  }

  if (env.NODE_ENV !== "production") {
    console.info(`\n[e-posta:geliştirme] Kime: ${input.to}\nKonu: ${input.subject}\n${input.text ?? input.html}\n`);
    return { ok: true, provider: "console" };
  }

  return {
    ok: false,
    error: "E-posta servisi yapılandırılmadı. .env içine RESEND_API_KEY veya SMTP_* bilgilerini ekleyiniz.",
  };
}

export interface SendDocumentEmailInput {
  to: string;
  subject: string;
  html: string;
  attachmentName: string;
  attachmentBuffer: Buffer;
}

export function sendDocumentEmail(input: SendDocumentEmailInput): Promise<SendMailResult> {
  return sendMail({
    to: input.to,
    subject: input.subject,
    html: input.html,
    attachments: [{ filename: input.attachmentName, content: input.attachmentBuffer, contentType: "application/pdf" }],
  });
}

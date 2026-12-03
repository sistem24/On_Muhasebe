"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction, EDocumentDirection, type EDocumentKind, type EIntegratorEnv } from "@/generated/prisma/client";
import { writeAuditLogTx } from "@/lib/audit";
import { getEIntegratorAdapter } from "@/lib/e-integrator/adapter";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const configSchema = z.object({
  provider: z.string().min(2, "Entegratör adı zorunludur."),
  environment: z.enum(["TEST", "LIVE"]),
  apiUrl: z.string().url("Geçerli bir API URI giriniz."),
  username: z.string().min(2, "Kullanıcı adı zorunludur."),
  secret: z.string().min(2, "Şifre / API anahtarı zorunludur."),
  invoiceSeries: z.string().min(2).max(6),
  waybillSeries: z.string().min(2).max(6),
});

export async function saveEIntegratorConfigAction(input: z.infer<typeof configSchema>) {
  const ctx = await requireTenantContext("settings:manage");
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz entegratör ayarı." };
  }

  const d = parsed.data;
  const adapter = getEIntegratorAdapter(d.provider);
  const test = await adapter.testConnection({
    provider: d.provider,
    environment: d.environment as EIntegratorEnv,
    apiUrl: d.apiUrl,
    username: d.username,
    encryptedSecret: d.secret,
    invoiceSeries: d.invoiceSeries,
    waybillSeries: d.waybillSeries,
  });

  if (!test.ok) {
    return { ok: false as const, error: test.message };
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.eIntegratorConfig.findFirst({ where: { tenantId: ctx.tenant.id } });
    if (existing) {
      await tx.eIntegratorConfig.update({
        where: { id: existing.id, tenantId: ctx.tenant.id },
        data: {
          provider: d.provider.trim(),
          environment: d.environment as EIntegratorEnv,
          apiUrl: d.apiUrl.trim(),
          username: d.username.trim(),
          encryptedSecret: d.secret,
          invoiceSeries: d.invoiceSeries.trim().toUpperCase(),
          waybillSeries: d.waybillSeries.trim().toUpperCase(),
          isActive: true,
        },
      });
    } else {
      await tx.eIntegratorConfig.create({
        data: {
          tenantId: ctx.tenant.id,
          provider: d.provider.trim(),
          environment: d.environment as EIntegratorEnv,
          apiUrl: d.apiUrl.trim(),
          username: d.username.trim(),
          encryptedSecret: d.secret,
          invoiceSeries: d.invoiceSeries.trim().toUpperCase(),
          waybillSeries: d.waybillSeries.trim().toUpperCase(),
        },
      });
    }

    await writeAuditLogTx(tx, {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      module: "e-documents",
      action: AuditAction.UPDATE,
      recordId: ctx.tenant.id,
      summary: `e-Entegratör ayarları güncellendi: ${d.provider} (${d.environment})`,
    });
  });

  revalidatePath("/dashboard/e-documents");
  return { ok: true as const, message: test.message };
}

export async function sendEInvoiceAction(invoiceId: string, kind: "E_FATURA" | "E_ARSIV") {
  const ctx = await requireTenantContext("invoice:manage");

  try {
    const [config, invoice] = await Promise.all([
      prisma.eIntegratorConfig.findFirst({ where: { tenantId: ctx.tenant.id, isActive: true } }),
      prisma.invoice.findFirst({
        where: { id: invoiceId, tenantId: ctx.tenant.id },
        include: { counterparty: true },
      }),
    ]);

    if (!config) throw new Error("Önce e-Entegratör API ayarlarını kaydediniz.");
    if (!invoice) throw new Error("Fatura bulunamadı.");

    const adapter = getEIntegratorAdapter(config.provider);
    const result = await adapter.sendDocument(config, {
      kind: kind as EDocumentKind,
      documentNumber: invoice.invoiceNumber,
      counterpartyName: invoice.counterparty.name,
      counterpartyTaxNumber: invoice.counterparty.taxNumber,
      grandTotal: Number(invoice.grandTotal),
      currency: invoice.currency,
    });

    await prisma.$transaction(async (tx) => {
      const doc = await tx.eDocument.create({
        data: {
          tenantId: ctx.tenant.id,
          invoiceId: invoice.id,
          kind: kind as EDocumentKind,
          direction: EDocumentDirection.OUTBOUND,
          ettn: result.ettn,
          envelopeId: result.envelopeId,
          status: result.status,
          rawResponse: result.rawResponse,
          sentAt: new Date(),
        },
      });

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "e-documents",
        action: AuditAction.CREATE,
        recordId: doc.id,
        summary: `${invoice.invoiceNumber} için ${kind} gönderildi (ETTN: ${result.ettn})`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Belge gönderilemedi." };
  }

  revalidatePath("/dashboard/e-documents");
  return { ok: true as const };
}

export async function syncInboundEDocumentsAction() {
  const ctx = await requireTenantContext("invoice:manage");

  try {
    const config = await prisma.eIntegratorConfig.findFirst({
      where: { tenantId: ctx.tenant.id, isActive: true },
    });
    if (!config) throw new Error("Önce e-Entegratör API ayarlarını kaydediniz.");

    const adapter = getEIntegratorAdapter(config.provider);
    const incoming = await adapter.fetchInboundDocuments(config);

    await prisma.$transaction(async (tx) => {
      for (const item of incoming) {
        await tx.eDocument.create({
          data: {
            tenantId: ctx.tenant.id,
            kind: item.kind,
            direction: EDocumentDirection.INBOUND,
            ettn: item.ettn,
            status: "ACCEPTED",
            rawResponse: item.rawResponse,
            sentAt: item.issueDate,
          },
        });
      }
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "e-documents",
        action: AuditAction.CREATE,
        recordId: ctx.tenant.id,
        summary: `Gelen e-Belgeler senkronize edildi (${incoming.length} belge)`,
      });
    });

    revalidatePath("/dashboard/e-documents");
    return { ok: true as const, count: incoming.length };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Gelen belgeler alınamadı." };
  }
}

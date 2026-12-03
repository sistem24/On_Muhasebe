"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction, type InvoiceType, type Prisma } from "@/generated/prisma/client";
import { nextCounterpartyCode } from "@/lib/accounting/codes";
import { InvoiceCalcError } from "@/lib/accounting/invoice-calc";
import { AccountingError, cancelInvoice, postInvoice } from "@/lib/accounting/invoice-posting";
import { writeAuditLogTx } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

const draftSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  type: z.enum(["SALES", "PURCHASE", "SALES_RETURN", "PURCHASE_RETURN"]),
  payload: z.record(z.string(), z.unknown()),
});

const invoiceLineSchema = z.object({
  productId: z.string().min(1, "Her kalem için stok/hizmet kartı seçiniz."),
  description: z.string().max(300).optional(),
  quantity: z.coerce.number().positive("Miktar sıfırdan büyük olmalıdır."),
  unitPrice: z.coerce.number().min(0, "Birim fiyat negatif olamaz."),
  discountRate: z.coerce.number().min(0).max(100).default(0),
  vatRate: z.coerce.number().min(0).max(100),
  withholdingTenths: z.coerce.number().int().min(0).max(10).default(0),
});

const invoiceSchema = z
  .object({
    /** Yalnız alınan faturalarda (alış, satış iadesi): karşı tarafın belge numarası */
    externalNumber: z.string().max(40).optional(),
    type: z.enum(["SALES", "PURCHASE", "SALES_RETURN", "PURCHASE_RETURN"]),
    counterpartyId: z.string().min(1, "Cari seçimi zorunludur."),
    issueDate: z.iso.date("Geçerli bir düzenleme tarihi giriniz."),
    dueDate: z.iso.date().optional().or(z.literal("")),
    currency: z.enum(["TRY", "USD", "EUR"]),
    exchangeRate: z.coerce.number().min(0).default(1),
    notes: z.string().max(1000).optional(),
    draftId: z.string().optional(),
    items: z.array(invoiceLineSchema).min(1, "En az bir fatura satırı eklemelisiniz.").max(200),
  })
  .refine((d) => !d.dueDate || d.dueDate >= d.issueDate, {
    message: "Vade tarihi düzenleme tarihinden önce olamaz.",
    path: ["dueDate"],
  })
  .refine((d) => d.currency === "TRY" || d.exchangeRate > 0, {
    message: "Dövizli fatura için kur giriniz.",
    path: ["exchangeRate"],
  });

export type CreateInvoiceInput = z.input<typeof invoiceSchema>;

function userMessage(err: unknown, fallback: string): string {
  if (err instanceof AccountingError || err instanceof InvoiceCalcError) return err.message;
  console.error(fallback, err);
  return fallback;
}

export async function createInvoiceAction(input: CreateInvoiceInput) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz fatura verisi." };
  }
  const data = parsed.data;

  try {
    const invoiceNumber = await prisma.$transaction(async (tx) => {
      const { invoice, totals } = await postInvoice(tx, {
        tenantId: ctx.tenant.id,
        kind: data.type,
        counterpartyId: data.counterpartyId,
        issueDate: new Date(data.issueDate),
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        currency: data.currency,
        exchangeRate: data.exchangeRate,
        externalNumber: data.externalNumber,
        notes: data.notes,
        lines: data.items,
      });

      if (data.draftId) {
        await tx.invoiceDraft.deleteMany({
          where: { id: data.draftId, tenantId: ctx.tenant.id, userId: ctx.user.id },
        });
      }

      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "invoice",
        action: AuditAction.CREATE,
        recordId: invoice.id,
        summary: `Fatura kaydedildi: ${invoice.invoiceNumber} (${totals.payableTotal.toFixed(2)} ${data.currency})`,
      });
      return invoice.invoiceNumber;
    });

    revalidatePath("/dashboard/invoice");
    revalidatePath("/dashboard/crm");
    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/default");
    return { ok: true as const, invoiceNumber };
  } catch (err) {
    return { ok: false as const, error: userMessage(err, "Fatura kaydedilemedi.") };
  }
}

const cancelSchema = z.object({
  invoiceId: z.string().min(1),
  reason: z.string().trim().min(3, "İptal nedenini yazınız.").max(300),
});

export async function cancelInvoiceAction(input: z.input<typeof cancelSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz iptal isteği." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const invoice = await cancelInvoice(tx, ctx.tenant.id, parsed.data.invoiceId, parsed.data.reason);
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "invoice",
        action: AuditAction.DELETE,
        recordId: invoice.id,
        summary: `Fatura iptal edildi: ${invoice.invoiceNumber} — ${parsed.data.reason}`,
      });
    });
  } catch (err) {
    return { ok: false as const, error: userMessage(err, "Fatura iptal edilemedi.") };
  }

  revalidatePath("/dashboard/invoice");
  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/default");
  return { ok: true as const };
}

export async function saveInvoiceDraftAction(input: z.infer<typeof draftSchema>) {
  const ctx = await requireTenantContext("invoice:manage");
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Taslak kaydedilemedi." };
  }

  const payload = parsed.data.payload as Prisma.InputJsonValue;

  if (parsed.data.id) {
    const updated = await prisma.invoiceDraft.updateMany({
      where: { id: parsed.data.id, tenantId: ctx.tenant.id, userId: ctx.user.id },
      data: {
        title: parsed.data.title,
        type: parsed.data.type as InvoiceType,
        payload,
      },
    });
    if (updated.count > 0) {
      revalidatePath("/dashboard/invoice");
      return { ok: true as const, draftId: parsed.data.id };
    }
  }

  const created = await prisma.invoiceDraft.create({
    data: {
      tenantId: ctx.tenant.id,
      userId: ctx.user.id,
      title: parsed.data.title,
      type: parsed.data.type as InvoiceType,
      payload,
    },
  });

  revalidatePath("/dashboard/invoice");
  return { ok: true as const, draftId: created.id };
}

export async function deleteInvoiceDraftAction(draftId: string) {
  const ctx = await requireTenantContext("invoice:manage");
  await prisma.invoiceDraft.deleteMany({
    where: { id: draftId, tenantId: ctx.tenant.id, userId: ctx.user.id },
  });
  revalidatePath("/dashboard/invoice");
  return { ok: true as const };
}

const quickCounterpartySchema = z.object({
  name: z.string().min(2, "Cari adı en az 2 karakter olmalıdır."),
  email: z.string().email("Geçerli bir e-posta giriniz.").optional().or(z.literal("")),
  taxNumber: z.string().optional(),
  address: z.string().optional(),
});

export async function quickCreateCounterpartyAction(input: z.infer<typeof quickCounterpartySchema>) {
  const ctx = await requireTenantContext("counterparty:manage");
  const parsed = quickCounterpartySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz cari bilgisi." };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const code = await nextCounterpartyCode(tx, ctx.tenant.id, "CUSTOMER");
      const card = await tx.counterparty.create({
        data: {
          tenantId: ctx.tenant.id,
          code,
          name: parsed.data.name.trim(),
          type: "CUSTOMER",
          email: parsed.data.email?.trim() || null,
          taxNumber: parsed.data.taxNumber?.trim() || null,
          address: parsed.data.address?.trim() || null,
        },
      });
      await writeAuditLogTx(tx, {
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
        module: "counterparty",
        action: AuditAction.CREATE,
        recordId: card.id,
        summary: `Fatura ekranından yeni cari eklendi: ${card.name}`,
      });
      return card;
    });

    revalidatePath("/dashboard/invoice");
    revalidatePath("/dashboard/crm");
    return {
      ok: true as const,
      counterparty: {
        id: created.id,
        name: created.name,
        email: created.email ?? "",
        addressLines: created.address ? created.address.split(/\r?\n/) : [],
        taxId: created.taxNumber ?? "",
        currency: created.currency,
      },
    };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Cari kart oluşturulamadı." };
  }
}

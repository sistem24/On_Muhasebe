"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { MODULE_CATALOG } from "@/lib/rbac";
import { requireTenantContext } from "@/lib/tenant-context";

const updateTenantSchema = z.object({
  name: z.string().min(2, "Firma adı en az 2 karakter olmalıdır."),
  taxOffice: z.string().optional(),
  taxNumber: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Geçerli bir e-posta adresi giriniz.").or(z.literal("")).optional(),
  address: z.string().optional(),
  baseCurrency: z.enum(["TRY", "USD", "EUR"]),
});

export async function updateTenantProfileAction(formData: z.infer<typeof updateTenantSchema>) {
  const ctx = await requireTenantContext("settings:manage");
  const parsed = updateTenantSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz firma bilgisi." };
  }

  if (parsed.data.baseCurrency !== ctx.tenant.baseCurrency) {
    const invoiceCount = await prisma.invoice.count({ where: { tenantId: ctx.tenant.id } });
    if (invoiceCount > 0) {
      return { ok: false as const, error: "Fatura kaydı olan firmanın ana para birimi değiştirilemez." };
    }
  }

  await prisma.tenant.update({
    where: { id: ctx.tenant.id },
    data: {
      name: parsed.data.name.trim(),
      taxOffice: parsed.data.taxOffice?.trim() || null,
      taxNumber: parsed.data.taxNumber?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      email: parsed.data.email?.trim() || null,
      address: parsed.data.address?.trim() || null,
      baseCurrency: parsed.data.baseCurrency,
    },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "settings",
    action: AuditAction.UPDATE,
    recordId: ctx.tenant.id,
    summary: `Firma bilgileri güncellendi: ${parsed.data.name}`,
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true as const };
}

export async function updateHiddenModulesAction(hiddenModules: string[]) {
  const ctx = await requireTenantContext("settings:manage");

  const lockableIds = new Set<string>(MODULE_CATALOG.filter((m) => m.lockable).map((m) => m.id));
  const sanitized = hiddenModules.filter((id) => lockableIds.has(id));

  await prisma.tenantUiConfig.upsert({
    where: { tenantId: ctx.tenant.id },
    update: { hiddenModules: sanitized },
    create: {
      tenantId: ctx.tenant.id,
      hiddenModules: sanitized,
    },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "settings",
    action: AuditAction.UPDATE,
    recordId: ctx.tenant.id,
    summary: `Menü görünürlüğü güncellendi (${sanitized.length} modül gizli)`,
    payload: { hiddenModules: sanitized },
  });

  revalidatePath("/dashboard", "layout");
  return { ok: true as const, hiddenModules: sanitized };
}

const accountingSettingsSchema = z.object({
  invoiceSeries: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3}$/, "Fatura serisi 3 karakter olmalı ve yalnız büyük harf/rakam içermelidir."),
  allowNegativeStock: z.boolean(),
});

/** Fatura numara serisi ve eksi stok politikası. Seri değişince yeni faturalar yeni seriden 1'den numaralanır. */
export async function updateAccountingSettingsAction(input: z.input<typeof accountingSettingsSchema>) {
  const ctx = await requireTenantContext("settings:manage");
  const parsed = accountingSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Geçersiz ayar." };
  }

  await prisma.tenant.update({
    where: { id: ctx.tenant.id },
    data: { invoiceSeries: parsed.data.invoiceSeries, allowNegativeStock: parsed.data.allowNegativeStock },
  });

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "settings",
    action: AuditAction.UPDATE,
    recordId: ctx.tenant.id,
    summary: `Muhasebe ayarları: seri ${parsed.data.invoiceSeries}, eksi stok ${parsed.data.allowNegativeStock ? "açık" : "kapalı"}`,
  });

  revalidatePath("/dashboard/settings");
  return { ok: true as const };
}

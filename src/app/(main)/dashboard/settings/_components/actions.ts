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

import type { AuditAction, Prisma } from "@/generated/prisma/client";
import { prisma, prismaUnscoped, type ScopedTransactionClient } from "@/lib/prisma";

export interface AuditLogInput {
  tenantId: string;
  userId?: string | null;
  module: string;
  action: AuditAction;
  recordId: string;
  summary: string;
  payload?: Prisma.InputJsonValue;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      module: input.module,
      action: input.action,
      recordId: input.recordId,
      summary: input.summary,
      payload: input.payload,
    },
  });
}

export async function writeAuditLogTx(tx: ScopedTransactionClient, input: AuditLogInput): Promise<void> {
  await tx.auditLog.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      module: input.module,
      action: input.action,
      recordId: input.recordId,
      summary: input.summary,
      payload: input.payload,
    },
  });
}

/**
 * Kimlik olayları (oturum açma, şifre değişikliği/sıfırlama) için güvenlik kaydı. Kullanıcının firması yoksa
 * (kurulum öncesi) kayıt yazılmaz. Kayıt hatası kimlik doğrulama akışını asla bozmaz.
 */
export async function recordAuthEvent(userId: string, summary: string): Promise<void> {
  try {
    const user = await prismaUnscoped.user.findUnique({ where: { id: userId }, select: { tenantId: true } });
    if (!user?.tenantId) return;
    await writeAuditLog({
      tenantId: user.tenantId,
      userId,
      module: "auth",
      action: "UPDATE",
      recordId: userId,
      summary,
    });
  } catch (err) {
    console.error("Kimlik olayı kaydedilemedi:", err);
  }
}

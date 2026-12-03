import type { AuditAction, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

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

export async function writeAuditLogTx(tx: Prisma.TransactionClient, input: AuditLogInput): Promise<void> {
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

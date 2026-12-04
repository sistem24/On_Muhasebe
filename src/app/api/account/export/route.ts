import { NextResponse } from "next/server";

import { LEGAL_VERSION } from "@/config/legal";
import { writeAuditLog } from "@/lib/audit";
import { prisma, prismaUnscoped } from "@/lib/prisma";
import { RATE_LIMITS, rateLimitResponse } from "@/lib/rate-limit";
import { requireApiTenantContext } from "@/lib/tenant-context";

/**
 * KVKK m.11 — kullanıcının kendi kişisel verilerinin dökümü (JSON). Firma iş verileri bu dökümde yer almaz;
 * onlar firma yöneticisinin yedeğindedir. Şifre özeti ve oturum belirteçleri güvenlik gereği verilmez.
 */
export async function GET() {
  const guard = await requireApiTenantContext();
  if (!guard.ok) return guard.response;
  const { ctx } = guard;
  const limited = rateLimitResponse(RATE_LIMITS.export, ctx.user.id);
  if (limited) return limited;

  const [user, sessions, auditEvents] = await Promise.all([
    // tenant-scope-scan: ok — oturum kullanıcısının kendi kaydı
    prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        isActive: true,
        legalAcceptedAt: true,
        legalVersion: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { name: true } },
      },
    }),
    prismaUnscoped.session.findMany({
      where: { userId: ctx.user.id },
      select: { createdAt: true, updatedAt: true, expiresAt: true, ipAddress: true, userAgent: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.findMany({
      where: { tenantId: ctx.tenant.id, userId: ctx.user.id },
      select: { createdAt: true, module: true, action: true, summary: true },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
  ]);

  await writeAuditLog({
    tenantId: ctx.tenant.id,
    userId: ctx.user.id,
    module: "auth",
    action: "UPDATE",
    recordId: ctx.user.id,
    summary: "Kişisel veri dökümü indirildi (KVKK m.11)",
  });

  const body = {
    generatedAt: new Date().toISOString(),
    currentLegalVersion: LEGAL_VERSION,
    note: "Bu dosya yalnızca kullanıcı hesabınıza ait kişisel verileri içerir. Firma iş verileri firma yöneticisinin yedeğindedir.",
    company: { name: ctx.tenant.name },
    user: user ? { ...user, role: user.role?.name ?? null } : null,
    sessions,
    activity: auditEvents,
  };

  return new NextResponse(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="kisisel-verilerim.json"',
      "Cache-Control": "no-store",
    },
  });
}

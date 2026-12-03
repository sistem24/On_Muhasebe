import { NextResponse } from "next/server";

import { AuditAction } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { getSessionContext } from "@/lib/tenant-context";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant || !ctx.user) {
    return NextResponse.json({ error: "Yetkisiz veya veritabanı bağlantısı yok." }, { status: 401 });
  }
  if (!hasPermission(ctx.permissions, "settings:manage")) {
    return NextResponse.json({ error: "Yedekleme yetkiniz bulunmuyor." }, { status: 403 });
  }

  const tenantId = ctx.tenant.id;
  const [counterparties, products, invoices, cashRegisters, bankAccounts, expenses, employees, vehicles, assets] =
    await Promise.all([
      prisma.counterparty.findMany({ where: { tenantId } }),
      prisma.product.findMany({ where: { tenantId } }),
      prisma.invoice.findMany({ where: { tenantId }, include: { items: true } }),
      prisma.cashRegister.findMany({ where: { tenantId } }),
      prisma.bankAccount.findMany({ where: { tenantId } }),
      prisma.expense.findMany({ where: { tenantId } }),
      prisma.employee.findMany({ where: { tenantId } }),
      prisma.vehicle.findMany({ where: { tenantId }, include: { maintenances: true } }),
      prisma.asset.findMany({ where: { tenantId }, include: { assignments: true } }),
    ]);

  await writeAuditLog({
    tenantId,
    userId: ctx.user.id,
    module: "backup",
    action: AuditAction.CREATE,
    recordId: tenantId,
    summary: "Firma veritabanı JSON yedeği indirildi.",
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    tenant: { id: ctx.tenant.id, name: ctx.tenant.name, baseCurrency: ctx.tenant.baseCurrency },
    counterparties,
    products,
    invoices,
    cashRegisters,
    bankAccounts,
    expenses,
    employees,
    vehicles,
    assets,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="onmuhasebe-yedek-${ctx.tenant.slug}.json"`,
    },
  });
}

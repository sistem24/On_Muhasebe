import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { EIntegratorEnv } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { EDocumentsWorkspace } from "./_components/e-documents-workspace";

export const metadata: Metadata = {
  title: `e-İşlemler | ${APP_CONFIG.name}`,
  description: "e-Fatura, e-Arşiv, e-İrsaliye gönderimi, gelen belgeler ve entegratör ayarları.",
  alternates: { canonical: "/dashboard/e-documents" },
};

export default async function EDocumentsPage() {
  const ctx = await requireTenantContext("invoice:manage");

  const tenantId = ctx.tenant.id;
  const [config, docs, invoices] = await Promise.all([
    prisma.eIntegratorConfig.findFirst({ where: { tenantId } }),
    prisma.eDocument.findMany({
      where: { tenantId },
      include: { invoice: { select: { invoiceNumber: true } }, waybill: { select: { waybillNumber: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.invoice.findMany({
      where: { tenantId, status: { not: "CANCELLED" }, eDocuments: { none: {} } },
      include: { counterparty: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);

  return (
    <EDocumentsWorkspace
      dbReady
      config={{
        provider: config?.provider ?? "Uyumsoft",
        environment: config?.environment ?? EIntegratorEnv.TEST,
        apiUrl: config?.apiUrl ?? "https://efatura-test.uyumsoft.com.tr/Services/Integration",
        username: config?.username ?? "",
        invoiceSeries: config?.invoiceSeries ?? "FTR",
        waybillSeries: config?.waybillSeries ?? "IRS",
      }}
      documents={docs.map((d) => ({
        id: d.id,
        kind: d.kind,
        direction: d.direction,
        ettn: d.ettn,
        documentNo: d.invoice?.invoiceNumber ?? d.waybill?.waybillNumber ?? "Gelen Belge",
        status: d.status,
        sentAt: d.sentAt ? fmtDate(d.sentAt) : fmtDate(d.createdAt),
      }))}
      pendingInvoices={invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        counterpartyName: inv.counterparty.name,
        grandTotal: Number(inv.grandTotal),
        currency: inv.currency,
      }))}
    />
  );
}

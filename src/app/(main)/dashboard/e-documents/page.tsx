import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { EDocumentDirection, EDocumentKind, EDocumentStatus, EIntegratorEnv } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { EDocumentsWorkspace } from "./_components/e-documents-workspace";

export const metadata: Metadata = {
  title: `e-İşlemler | ${APP_CONFIG.name}`,
  description: "e-Fatura, e-Arşiv, e-İrsaliye gönderimi, gelen belgeler ve entegratör ayarları.",
  alternates: { canonical: "/dashboard/e-documents" },
};

export default async function EDocumentsPage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <EDocumentsWorkspace
        dbReady={false}
        config={{
          provider: "Uyumsoft",
          environment: EIntegratorEnv.TEST,
          apiUrl: "https://efatura-test.uyumsoft.com.tr/Services/Integration",
          username: "UyumsoftTest",
          invoiceSeries: "FTR",
          waybillSeries: "IRS",
        }}
        documents={[
          {
            id: "ed1",
            kind: EDocumentKind.E_FATURA,
            direction: EDocumentDirection.OUTBOUND,
            ettn: "8A4F1C92-1234-4B56-9A8B-001122334455",
            documentNo: "FTR-2026-001",
            status: EDocumentStatus.ACCEPTED,
            sentAt: "01.12.2026",
          },
        ]}
        pendingInvoices={[
          {
            id: "inv1",
            invoiceNumber: "FTR-2026-002",
            counterpartyName: "Anadolu Makine Ltd.",
            grandTotal: 145000,
            currency: "TRY",
          },
        ]}
      />
    );
  }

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

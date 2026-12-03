import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { InvoiceStatus, InvoiceType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import type { InvoiceFormValues } from "./_components/data";
import { InvoiceWorkspace } from "./_components/invoice-workspace";

export const metadata: Metadata = {
  title: `Fatura & Taslaklar | ${APP_CONFIG.name}`,
  description:
    "Alış, satış ve iade faturaları, canlı kağıt önizleme, stok/hizmet satırları ve otomatik taslak kurtarma.",
  alternates: {
    canonical: "/dashboard/invoice",
  },
};

export default async function InvoicePage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    return (
      <InvoiceWorkspace
        dbReady={false}
        tenantInfo={{
          name: "Demo KOBİ A.Ş.",
          email: "info@demokobi.com.tr",
          phone: "+90 (216) 555 00 00",
          website: "demokobi.com.tr",
          addressLines: ["Organize Sanayi Bölgesi 1. Cadde No:14", "İstanbul, Türkiye"],
          taxId: "Kadıköy V.D. / 1234567890",
          issuerName: "Demo Yönetici",
        }}
        bankAccounts={[
          {
            id: "bank1",
            bankName: "Örnek İş Bankası",
            branch: "Kadıköy Şubesi",
            accountNumber: "1234567",
            iban: "TR12 0006 4000 0011 2345 6789 01",
            currency: "TRY",
          },
        ]}
        counterparties={[
          {
            id: "cp1",
            name: "Anadolu Makine Ltd.",
            email: "finans@anadolumakine.com",
            addressLines: ["İkitelli OSB Mah. No:42", "Başakşehir, İstanbul"],
            taxId: "İkitelli V.D. / 9876543210",
          },
          {
            id: "cp2",
            name: "Marmara Lojistik A.Ş.",
            email: "muhasebe@marmaralojistik.com",
            addressLines: ["Gebze OSB 4. Sokak No:8", "Kocaeli, Türkiye"],
            taxId: "Gebze V.D. / 4567891230",
          },
        ]}
        products={[
          {
            id: "p1",
            code: "STK-101",
            name: "Endüstriyel Pompa X200",
            kind: "FINISHED_GOOD",
            salePrice: 29000,
            purchasePrice: 18500,
            vatRate: 20,
          },
          {
            id: "p2",
            code: "HZM-001",
            name: "Kurulum ve Devreye Alma Hizmeti",
            kind: "SERVICE",
            salePrice: 2500,
            purchasePrice: 0,
            vatRate: 20,
          },
        ]}
        invoices={[
          {
            id: "inv1",
            invoiceNumber: "FTR-2026-001",
            type: InvoiceType.SALES,
            counterpartyId: "cp1",
            counterpartyName: "Anadolu Makine Ltd.",
            counterpartyEmail: "finans@anadolumakine.com",
            counterpartyAddressLines: ["İkitelli OSB Mah. No:42", "Başakşehir, İstanbul"],
            counterpartyTaxId: "İkitelli V.D. / 9876543210",
            issueDateIso: "2026-12-01",
            dueDateIso: "2026-12-15",
            issueDate: "01.12.2026",
            currency: "TRY",
            subtotal: 120833.33,
            discountTotal: 0,
            vatTotal: 24166.67,
            grandTotal: 145000,
            paidAmount: 60000,
            status: InvoiceStatus.PARTIAL_PAID,
            notes: "Örnek kısmi ödenmiş fatura",
            items: [
              {
                id: "ii1",
                productId: "p1",
                description: "Endüstriyel Pompa X200",
                quantity: 4,
                unitPrice: 29000,
                discountRate: 0,
                vatRate: 20,
              },
            ],
          },
        ]}
        drafts={[]}
      />
    );
  }

  const tenantId = ctx.tenant.id;
  const [tenantRecord, bankAccounts, counterparties, products, invoices, drafts] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, email: true, phone: true, address: true, taxOffice: true, taxNumber: true },
    }),
    prisma.bankAccount.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, bankName: true, branch: true, accountNumber: true, iban: true, currency: true },
      orderBy: { bankName: "asc" },
    }),
    prisma.counterparty.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, email: true, address: true, taxOffice: true, taxNumber: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, code: true, name: true, kind: true, salePrice: true, purchasePrice: true, vatRate: true },
      orderBy: { code: "asc" },
    }),
    prisma.invoice.findMany({
      where: { tenantId },
      include: {
        counterparty: {
          select: { name: true, email: true, address: true, taxOffice: true, taxNumber: true },
        },
        items: {
          include: {
            product: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.invoiceDraft.findMany({
      where: { tenantId, userId: ctx.user?.id },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);
  const splitAddress = (raw?: string | null) =>
    raw
      ?.split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean) ?? [];
  const joinTax = (office?: string | null, num?: string | null) => [office, num].filter(Boolean).join(" / ");

  return (
    <InvoiceWorkspace
      dbReady
      tenantInfo={{
        name: tenantRecord?.name ?? ctx.tenant.name,
        email: tenantRecord?.email ?? ctx.user?.email ?? "",
        phone: tenantRecord?.phone ?? "",
        website: "",
        addressLines: splitAddress(tenantRecord?.address),
        taxId: joinTax(tenantRecord?.taxOffice, tenantRecord?.taxNumber),
        issuerName: ctx.user?.name ?? "Firma Yetkilisi",
      }}
      bankAccounts={bankAccounts}
      counterparties={counterparties.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email ?? "",
        addressLines: splitAddress(c.address),
        taxId: joinTax(c.taxOffice, c.taxNumber),
      }))}
      products={products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        kind: p.kind,
        salePrice: Number(p.salePrice),
        purchasePrice: Number(p.purchasePrice),
        vatRate: Number(p.vatRate),
      }))}
      invoices={invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        type: inv.type,
        counterpartyId: inv.counterpartyId,
        counterpartyName: inv.counterparty.name,
        counterpartyEmail: inv.counterparty.email ?? "",
        counterpartyAddressLines: splitAddress(inv.counterparty.address),
        counterpartyTaxId: joinTax(inv.counterparty.taxOffice, inv.counterparty.taxNumber),
        issueDateIso: inv.issueDate.toISOString().slice(0, 10),
        dueDateIso: inv.dueDate ? inv.dueDate.toISOString().slice(0, 10) : inv.issueDate.toISOString().slice(0, 10),
        issueDate: fmtDate(inv.issueDate),
        currency: inv.currency,
        subtotal: Number(inv.subtotal),
        discountTotal: Number(inv.discountTotal),
        vatTotal: Number(inv.vatTotal),
        grandTotal: Number(inv.grandTotal),
        paidAmount: Number(inv.paidAmount),
        status: inv.status,
        notes: inv.notes ?? "",
        items: inv.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          description: it.description ?? it.product.name,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          discountRate: Number(it.discountRate),
          vatRate: Number(it.vatRate),
        })),
      }))}
      drafts={drafts.map((d) => ({
        id: d.id,
        title: d.title,
        type: d.type,
        updatedAt: fmtDate(d.updatedAt),
        payload: d.payload as unknown as Partial<InvoiceFormValues>,
      }))}
    />
  );
}

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import type { InvoiceFormValues, InvoiceToDetails } from "./_components/data";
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
  const ctx = await requireTenantContext("invoice:manage");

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
      select: { id: true, name: true, email: true, address: true, taxOffice: true, taxNumber: true, currency: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        code: true,
        name: true,
        kind: true,
        unit: true,
        salePrice: true,
        purchasePrice: true,
        vatRate: true,
        stockQuantity: true,
      },
      orderBy: { code: "asc" },
    }),
    prisma.invoice.findMany({
      where: { tenantId },
      include: {
        counterparty: {
          select: {
            id: true,
            name: true,
            email: true,
            address: true,
            taxOffice: true,
            taxNumber: true,
            currency: true,
          },
        },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.invoiceDraft.findMany({
      where: { tenantId, userId: ctx.user.id },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const fmtDate = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short" }).format(d);
  const isoDate = (d: Date) => d.toISOString().slice(0, 10);
  const splitAddress = (raw?: string | null) =>
    raw
      ?.split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean) ?? [];
  const joinTax = (office?: string | null, num?: string | null) => [office, num].filter(Boolean).join(" / ");
  const toClient = (c: (typeof counterparties)[number]): InvoiceToDetails => ({
    id: c.id,
    name: c.name,
    email: c.email ?? "",
    addressLines: splitAddress(c.address),
    taxId: joinTax(c.taxOffice, c.taxNumber),
    currency: c.currency,
  });

  return (
    <InvoiceWorkspace
      issuer={{
        name: tenantRecord?.name ?? ctx.tenant.name,
        email: tenantRecord?.email ?? "",
        phone: tenantRecord?.phone ?? "",
        website: "",
        addressLines: splitAddress(tenantRecord?.address),
        taxId: joinTax(tenantRecord?.taxOffice, tenantRecord?.taxNumber),
        issuerName: ctx.user.name,
      }}
      bankAccounts={bankAccounts}
      counterparties={counterparties.map(toClient)}
      products={products.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        kind: p.kind,
        unit: p.unit,
        salePrice: Number(p.salePrice),
        purchasePrice: Number(p.purchasePrice),
        vatRate: Number(p.vatRate),
        stockQuantity: Number(p.stockQuantity),
      }))}
      invoices={invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        type: inv.type,
        counterparty: toClient(inv.counterparty),
        issueDateIso: isoDate(inv.issueDate),
        dueDateIso: isoDate(inv.dueDate ?? inv.issueDate),
        issueDate: fmtDate(inv.issueDate),
        currency: inv.currency,
        exchangeRate: Number(inv.exchangeRate),
        grandTotal: Number(inv.grandTotal),
        payableTotal: Number(inv.payableTotal),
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
          withholdingTenths: it.withholdingTenths,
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

import { prisma } from "@/lib/prisma";

import type { StatementEntry } from "./crm-workspace";

const INVOICE_LABEL = {
  SALES: "Satış faturası",
  PURCHASE: "Alış faturası",
  SALES_RETURN: "Satış iade faturası",
  PURCHASE_RETURN: "Alış iade faturası",
} as const;

const METHOD_LABEL: Record<string, string> = {
  CASH: "Nakit",
  EFT_WIRE: "EFT/Havale",
  CREDIT_CARD: "Kredi kartı",
  CHEQUE: "Çek",
  PROMISSORY_NOTE: "Senet",
};

/**
 * Tek carinin ekstre kayıtları (carinin dövizinde). Fatura → cariye yansıyan tutar (tevkifat düşülmüş, kurla
 * çevrilmiş); tahsilat/ödeme hareketleri. Yalnız istenen cari yüklenir; tüm firmanın kayıtları istemciye gitmez.
 */
export async function loadStatementEntries(tenantId: string, counterpartyId: string): Promise<StatementEntry[]> {
  const [invoices, transactions] = await Promise.all([
    prisma.invoice.findMany({
      where: { tenantId, counterpartyId, status: { not: "CANCELLED" } },
      select: {
        id: true,
        type: true,
        invoiceNumber: true,
        issueDate: true,
        currency: true,
        exchangeRate: true,
        payableTotal: true,
        counterpartyAmount: true,
        items: {
          select: {
            description: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            product: { select: { name: true, unit: true } },
          },
        },
      },
    }),
    prisma.financialTransaction.findMany({
      where: { tenantId, counterpartyId, isReversed: false, type: { in: ["COLLECTION", "PAYMENT"] } },
      select: { id: true, type: true, method: true, amount: true, description: true, transactionDate: true },
    }),
  ]);

  return [
    ...invoices.map((inv) => {
      const isDebit = inv.type === "SALES" || inv.type === "PURCHASE_RETURN";
      const amount = Number(inv.counterpartyAmount);
      return {
        id: `inv-${inv.id}`,
        counterpartyId,
        dateIso: inv.issueDate.toISOString(),
        order: 0,
        documentNo: inv.invoiceNumber,
        description:
          inv.currency === "TRY"
            ? INVOICE_LABEL[inv.type]
            : `${INVOICE_LABEL[inv.type]} (${Number(inv.payableTotal).toFixed(2)} ${inv.currency} × ${Number(inv.exchangeRate)})`,
        debit: isDebit ? amount : 0,
        credit: isDebit ? 0 : amount,
        items: inv.items.map((item) => ({
          productName: item.description ?? item.product.name,
          quantity: Number(item.quantity),
          unit: item.product.unit,
          unitPrice: Number(item.unitPrice),
          lineTotal: Number(item.lineTotal),
          currency: inv.currency,
        })),
      };
    }),
    ...transactions.map((tx) => ({
      id: `tx-${tx.id}`,
      counterpartyId,
      dateIso: tx.transactionDate.toISOString(),
      order: 1,
      documentNo: METHOD_LABEL[tx.method] ?? tx.method,
      description: tx.description ?? (tx.type === "COLLECTION" ? "Tahsilat" : "Ödeme"),
      debit: tx.type === "PAYMENT" ? Number(tx.amount) : 0,
      credit: tx.type === "COLLECTION" ? Number(tx.amount) : 0,
    })),
  ];
}

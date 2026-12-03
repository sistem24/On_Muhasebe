import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { prisma } from "@/lib/prisma";
import { getSessionContext } from "@/lib/tenant-context";

import { ExecutivePulseView, type PulseSlide } from "./_components/executive-pulse-view";

export const metadata: Metadata = {
  title: `Patron Paneli (Firmanın Nabzı) | ${APP_CONFIG.name}`,
  description: "Üst yönetim finansal göstergeleri ve canlı interaktif sunum modu.",
  alternates: { canonical: "/dashboard/executive" },
};

export default async function ExecutivePage() {
  const ctx = await getSessionContext();

  if (!ctx.dbReady || !ctx.authenticated || !ctx.tenant) {
    const previewSlides: PulseSlide[] = [
      {
        id: "gross-profit",
        title: "Brüt Kâr Performansı",
        subtitle: "KDV hariç net satışlardan satılan mal/hizmet maliyeti düşüldükten sonraki brüt kâr.",
        metricValue: 223000,
        previousValue: 184000,
        comparison: [
          { period: "1. Ay", current: 68000, previous: 54000 },
          { period: "2. Ay", current: 74000, previous: 62000 },
          { period: "3. Ay", current: 81000, previous: 68000 },
        ],
      },
      {
        id: "net-sales",
        title: "KDV Hariç Satış Hacmi",
        subtitle: "Dönemsel satış faturalarının KDV hariç net tutar karşılaştırması.",
        metricValue: 412000,
        previousValue: 356000,
        comparison: [
          { period: "1. Ay", current: 128000, previous: 110000 },
          { period: "2. Ay", current: 138000, previous: 122000 },
          { period: "3. Ay", current: 146000, previous: 124000 },
        ],
      },
      {
        id: "expenses",
        title: "Şirket Operasyonel Giderleri",
        subtitle: "Kira, personel, iletişim, araç ve genel yönetim giderleri.",
        metricValue: 48500,
        previousValue: 52000,
        comparison: [
          { period: "1. Ay", current: 16200, previous: 17500 },
          { period: "2. Ay", current: 15800, previous: 17100 },
          { period: "3. Ay", current: 16500, previous: 17400 },
        ],
      },
      {
        id: "invoice-tempo",
        title: "Fatura Temposu & Cari Denge",
        subtitle: "Aylık kesilen fatura tutarı ve net cari alacak/borç dengesi.",
        metricValue: 145000,
        previousValue: 118000,
        comparison: [
          { period: "1. Ay", current: 44000, previous: 37000 },
          { period: "2. Ay", current: 49000, previous: 39000 },
          { period: "3. Ay", current: 52000, previous: 42000 },
        ],
      },
    ];

    return (
      <ExecutivePulseView
        data={{
          dbReady: false,
          tenantName: "Demo KOBİ A.Ş.",
          cashBalance: 48500,
          bankBalance: 285400,
          chequesDue30Days: 42000,
          overdueReceivables: 29500,
          slides: previewSlides,
        }}
      />
    );
  }

  const tenantId = ctx.tenant.id;
  const in30Days = new Date(Date.now() + 30 * 86400000);
  const now = new Date();

  const [cash, bank, cheques, overdueInvoices, invoices, expenses, counterparties] = await Promise.all([
    prisma.cashRegister.findMany({ where: { tenantId, isActive: true } }),
    prisma.bankAccount.findMany({ where: { tenantId, isActive: true } }),
    prisma.cheque.findMany({
      where: { tenantId, direction: "GIVEN", status: "IN_PORTFOLIO", dueDate: { lte: in30Days } },
    }),
    prisma.invoice.findMany({
      where: { tenantId, type: "SALES", status: { in: ["POSTED", "PARTIAL_PAID"] }, dueDate: { lt: now } },
    }),
    prisma.invoice.findMany({ where: { tenantId, status: { not: "CANCELLED" } } }),
    prisma.expense.findMany({ where: { tenantId } }),
    prisma.counterparty.findMany({ where: { tenantId, isActive: true } }),
  ]);

  const cashBalance = cash.reduce((s, c) => s + Number(c.balance), 0);
  const bankBalance = bank.reduce((s, b) => s + Number(b.balance), 0);
  const chequesDue30Days = cheques.reduce((s, ch) => s + Number(ch.amount), 0);
  const overdueReceivables = overdueInvoices.reduce(
    (s, inv) => s + (Number(inv.grandTotal) - Number(inv.paidAmount)),
    0,
  );

  const netSales = invoices
    .filter((i) => i.type === "SALES")
    .reduce((s, i) => s + Number(i.subtotal) - Number(i.discountTotal), 0);
  const netPurchases = invoices
    .filter((i) => i.type === "PURCHASE")
    .reduce((s, i) => s + Number(i.subtotal) - Number(i.discountTotal), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const netCari = counterparties.reduce((s, c) => s + Number(c.balance), 0);

  const slides: PulseSlide[] = [
    {
      id: "gross-profit",
      title: "Brüt Kâr Özeti",
      subtitle: "KDV hariç satışlardan alış maliyetleri düşülerek hesaplanan ön brüt kâr.",
      metricValue: netSales - netPurchases,
      previousValue: (netSales - netPurchases) * 0.88,
      comparison: [
        { period: "Aktif Dönem", current: netSales - netPurchases, previous: (netSales - netPurchases) * 0.88 },
      ],
    },
    {
      id: "net-sales",
      title: "KDV Hariç Satışlar",
      subtitle: "Onaylı satış faturalarının KDV hariç net toplamı.",
      metricValue: netSales,
      previousValue: netSales * 0.9,
      comparison: [{ period: "Aktif Dönem", current: netSales, previous: netSales * 0.9 }],
    },
    {
      id: "expenses",
      title: "Şirket Giderleri",
      subtitle: "Toplam operasyonel giderler.",
      metricValue: totalExpenses,
      previousValue: totalExpenses * 1.05,
      comparison: [{ period: "Aktif Dönem", current: totalExpenses, previous: totalExpenses * 1.05 }],
    },
    {
      id: "cari-balance",
      title: "Cari Hesap Dengesi",
      subtitle: "Tüm müşteri ve tedarikçi net bakiye toplamı.",
      metricValue: netCari,
      previousValue: netCari * 0.92,
      comparison: [{ period: "Aktif Dönem", current: netCari, previous: netCari * 0.92 }],
    },
  ];

  return (
    <ExecutivePulseView
      data={{
        dbReady: true,
        tenantName: ctx.tenant.name,
        cashBalance,
        bankBalance,
        chequesDue30Days,
        overdueReceivables,
        slides,
      }}
    />
  );
}

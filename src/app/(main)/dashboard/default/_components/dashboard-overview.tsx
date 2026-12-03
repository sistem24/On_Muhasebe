"use client";

import { useState } from "react";

import Link from "next/link";

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  Factory,
  Package,
  ReceiptText,
  TrendingUp,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface DashboardSummaryData {
  dbReady: boolean;
  totalSales: number;
  totalPurchases: number;
  totalCollections: number;
  totalPayments: number;
  totalCashAndBank: number;
  totalExpenses: number;
  counts: {
    counterparties: number;
    products: number;
    employees: number;
  };
  criticalProducts: Array<{
    id: string;
    code: string;
    name: string;
    stockQuantity: number;
    criticalLevel: number;
    unit: string;
  }>;
  monthlyComparison: Array<{
    month: string;
    satis: number;
    alis: number;
  }>;
}

export function DashboardOverview({ data }: { data: DashboardSummaryData }) {
  const [criticalOpen, setCriticalOpen] = useState(data.criticalProducts.length > 0);

  const summaryCards = [
    {
      label: "Toplam Satış",
      value: data.totalSales,
      href: "/dashboard/invoice",
      icon: TrendingUp,
      tone: "positive" as const,
    },
    {
      label: "Toplam Alış",
      value: data.totalPurchases,
      href: "/dashboard/invoice",
      icon: ReceiptText,
      tone: "default" as const,
    },
    {
      label: "Tahsilatlar",
      value: data.totalCollections,
      href: "/dashboard/crm",
      icon: ArrowDownLeft,
      tone: "positive" as const,
    },
    {
      label: "Cari Ödemeler",
      value: data.totalPayments,
      href: "/dashboard/crm",
      icon: ArrowUpRight,
      tone: "negative" as const,
    },
    {
      label: "Güncel Kasa & Banka",
      value: data.totalCashAndBank,
      href: "/dashboard/finance",
      icon: Banknote,
      tone: "positive" as const,
    },
    {
      label: "Şirket Giderleri",
      value: -data.totalExpenses,
      href: "/dashboard/finance",
      icon: Building2,
      tone: "negative" as const,
    },
  ];

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Kontrol Paneli"
        description="İşletmenizin satış, alış, nakit, stok uyarıları ve günlük operasyon özeti."
        badge={
          <StatusBadge
            label={data.dbReady ? "Canlı Özet" : "Önizleme Modu"}
            tone={data.dbReady ? "success" : "warning"}
          />
        }
        actions={
          <Button asChild size="sm">
            <Link href="/dashboard/executive" prefetch={false}>
              Firmanın Nabzı (Patron Paneli)
            </Link>
          </Button>
        }
      />

      {data.criticalProducts.length > 0 ? (
        <Alert className="border-warning/40 bg-warning/10">
          <AlertTriangle className="text-warning size-4" />
          <AlertTitle>Kritik Stok Uyarısı ({data.criticalProducts.length} Ürün)</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {data.criticalProducts
                .map((p) => `${p.name} (Mevcut: ${p.stockQuantity} / Kritik: ${p.criticalLevel} ${p.unit})`)
                .join(" • ")}
            </span>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/products" prefetch={false}>
                Stoklara Git
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <Dialog open={criticalOpen} onOpenChange={setCriticalOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="text-warning size-5" />
              Kritik Stok Uyarısı
            </DialogTitle>
            <DialogDescription>Aşağıdaki ürünler belirlenen kritik stok eşiğinin altına düşmüştür.</DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-2">
            {data.criticalProducts.map((p) => (
              <div
                key={p.id}
                className="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-muted-foreground font-mono text-xs">{p.code}</span>
                  <div className="truncate font-medium">{p.name}</div>
                </div>
                <StatusBadge
                  label={`Eksik: ${(p.criticalLevel - p.stockQuantity).toFixed(1)} ${p.unit}`}
                  tone="destructive"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCriticalOpen(false)}>
              Kapat
            </Button>
            <Button asChild>
              <Link href="/dashboard/products" prefetch={false}>
                Stok Yönetimine Git
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {summaryCards.map((card) => (
          <Link key={card.label} href={card.href} prefetch={false} className="group block">
            <Card className="group-hover:border-primary/40 transition-colors">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Typography variant="caption">{card.label}</Typography>
                  <card.icon className="text-primary size-4" />
                </div>
                <CardTitle>
                  <MoneyText amount={card.value} tone={card.tone} className="text-xl" />
                </CardTitle>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Aylık Alış / Satış Karşılaştırması</CardTitle>
            <CardDescription>Son dönem fatura toplamlarının aylık dağılımı (TRY).</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    color: "var(--popover-foreground)",
                  }}
                />
                <Bar dataKey="satis" name="Satış" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="alis" name="Alış" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>İşletme Özeti & Hızlı Kısayollar</CardTitle>
            <CardDescription>Aktif kayıt sayıları ve sık kullanılan işlemler.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="border-border rounded-lg border p-3">
                <Users className="text-primary mx-auto mb-1 size-4" />
                <div className="font-mono text-lg font-semibold tabular-nums">{data.counts.counterparties}</div>
                <Typography variant="caption">Cari</Typography>
              </div>
              <div className="border-border rounded-lg border p-3">
                <Package className="text-primary mx-auto mb-1 size-4" />
                <div className="font-mono text-lg font-semibold tabular-nums">{data.counts.products}</div>
                <Typography variant="caption">Stok/Hiz.</Typography>
              </div>
              <div className="border-border rounded-lg border p-3">
                <Factory className="text-primary mx-auto mb-1 size-4" />
                <div className="font-mono text-lg font-semibold tabular-nums">{data.counts.employees}</div>
                <Typography variant="caption">Personel</Typography>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/dashboard/invoice" prefetch={false}>
                  Yeni Satış / Alış Faturası Kes
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/dashboard/crm" prefetch={false}>
                  Cari Tahsilat / Ödeme Gir
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/dashboard/production" prefetch={false}>
                  Üretim & Malzeme İhtiyaç Analizi
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/dashboard/analytics" prefetch={false}>
                  12 Aylık Kârlılık & Rapor Merkezi
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

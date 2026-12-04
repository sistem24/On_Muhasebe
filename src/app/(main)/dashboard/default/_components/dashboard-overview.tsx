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
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MONTHLY_CHART_CONFIG = {
  satis: { label: "Satış", color: "var(--chart-1)" },
  alis: { label: "Alış", color: "var(--chart-2)" },
} satisfies ChartConfig;

export interface DashboardSummaryData {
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

const QUICK_LINKS = [
  { href: "/dashboard/invoice", label: "Yeni Satış / Alış Faturası Kes" },
  { href: "/dashboard/crm", label: "Cari Tahsilat / Ödeme Gir" },
  { href: "/dashboard/production", label: "Üretim & Malzeme İhtiyaç Analizi" },
  { href: "/dashboard/analytics", label: "Kârlılık & Rapor Merkezi" },
];

export function DashboardOverview({
  data,
  hiddenModules,
}: {
  data: DashboardSummaryData;
  /** Firmanın kapattığı ve kullanıcının izni olmayan modüller (menüyle aynı liste). */
  hiddenModules: string[];
}) {
  const canOpen = (href: string) => !hiddenModules.includes(href.split("/")[2] ?? "");
  const [criticalOpen, setCriticalOpen] = useState(data.criticalProducts.length > 0);

  const summaryCards = [
    {
      label: "Net Satış (KDV hariç)",
      value: data.totalSales,
      href: "/dashboard/invoice",
      icon: TrendingUp,
      tone: "positive" as const,
    },
    {
      label: "Net Alış (KDV hariç)",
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
      label: "Kasa & Banka (TL)",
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
        badge={<StatusBadge label="Canlı Özet" tone="success" />}
        actions={
          canOpen("/dashboard/executive") ? (
            <Button asChild size="sm">
              <Link href="/dashboard/executive" prefetch={false}>
                Firmanın Nabzı (Patron Paneli)
              </Link>
            </Button>
          ) : null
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
            {canOpen("/dashboard/products") ? (
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/products" prefetch={false}>
                  Stoklara Git
                </Link>
              </Button>
            ) : null}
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
                className="border-border text-body flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-muted-foreground text-caption font-mono">{p.code}</span>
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
            {canOpen("/dashboard/products") ? (
              <Button asChild>
                <Link href="/dashboard/products" prefetch={false}>
                  Stok Yönetimine Git
                </Link>
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {summaryCards.map((card) => {
          const content = (
            <Card key={card.label} className="group-hover:border-primary/40 transition-colors">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Typography variant="caption">{card.label}</Typography>
                  <card.icon className="text-primary size-4" />
                </div>
                <CardTitle>
                  <MoneyText amount={card.value} tone={card.tone} size="kpi" />
                </CardTitle>
              </CardHeader>
            </Card>
          );
          // İzin yoksa kart bilgi olarak görünür ama yetkisiz ekrana götürmez.
          return canOpen(card.href) ? (
            <Link key={card.label} href={card.href} prefetch={false} className="group block">
              {content}
            </Link>
          ) : (
            <div key={card.label}>{content}</div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Aylık Alış / Satış Karşılaştırması</CardTitle>
            <CardDescription>Son 6 ay, KDV hariç, TL karşılığı; iadeler düşülmüş.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={MONTHLY_CHART_CONFIG} className="h-72 w-full">
              <BarChart data={data.monthlyComparison} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={(v: number) => new Intl.NumberFormat("tr-TR", { notation: "compact" }).format(v)}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="satis" fill="var(--color-satis)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="alis" fill="var(--color-alis)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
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
                <div className="text-kpi tabular-nums">{data.counts.counterparties}</div>
                <Typography variant="caption">Cari</Typography>
              </div>
              <div className="border-border rounded-lg border p-3">
                <Package className="text-primary mx-auto mb-1 size-4" />
                <div className="text-kpi tabular-nums">{data.counts.products}</div>
                <Typography variant="caption">Stok/Hiz.</Typography>
              </div>
              <div className="border-border rounded-lg border p-3">
                <Factory className="text-primary mx-auto mb-1 size-4" />
                <div className="text-kpi tabular-nums">{data.counts.employees}</div>
                <Typography variant="caption">Personel</Typography>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {QUICK_LINKS.filter((link) => canOpen(link.href)).map((link) => (
                <Button key={link.href} asChild variant="outline" size="sm" className="justify-start">
                  <Link href={link.href} prefetch={false}>
                    {link.label}
                  </Link>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

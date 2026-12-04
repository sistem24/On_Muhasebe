"use client";

import { BarChart3, Layers, ListChecks, Receipt } from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PROFIT_CHART_CONFIG = {
  revenue: { label: "Net satış", color: "var(--chart-1)" },
  netProfit: { label: "Net ön kâr", color: "var(--chart-2)" },
} satisfies ChartConfig;

export interface MonthlyProfitRow {
  month: string;
  revenue: number;
  cogs: number;
  expenses: number;
  netProfit: number;
}

export interface TransactionDistributionRow {
  category: string;
  count: number;
  totalAmount: number;
}

export interface AllOperationRow {
  id: string;
  date: string;
  module: string;
  reference: string;
  description: string;
  amount: number;
}

export interface VatRow {
  month: string;
  outputVat: number;
  inputVat: number;
  reverseChargeVat: number;
  net: number;
}

export interface ReportsCenterData {
  monthlyProfit: MonthlyProfitRow[];
  vatRows: VatRow[];
  distributions: TransactionDistributionRow[];
  operations: AllOperationRow[];
  stockValuation: number;
  productionTotalCost: number;
  payrollTotal: number;
}

export function ReportsCenterView({ data }: { data: ReportsCenterData }) {
  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Raporlar & Yönetici Rapor Merkezi"
        description="12 aylık kârlılık ve stok dengesi, satılan mal maliyeti, işlem dağılımları ve tüm işlem listesi."
        badge={<StatusBadge label="Canlı Raporlama" tone="info" />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam Stok Maliyet Değeri</CardDescription>
            <CardTitle>
              <MoneyText amount={data.stockValuation} size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Üretim Malzeme Maliyeti</CardDescription>
            <CardTitle>
              <MoneyText amount={data.productionTotalCost} size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam Personel Ödemeleri</CardDescription>
            <CardTitle>
              <MoneyText amount={data.payrollTotal} size="kpi" />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="profitability" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profitability" className="gap-1.5">
            <BarChart3 className="size-3.5" />
            Kârlılık & Stok Dengesi (12 Ay)
          </TabsTrigger>
          <TabsTrigger value="distribution" className="gap-1.5">
            <Layers className="size-3.5" />
            İşlem Türü Dağılımı
          </TabsTrigger>
          <TabsTrigger value="vat" className="gap-1.5">
            <Receipt className="size-3.5" />
            KDV Özeti
          </TabsTrigger>
          <TabsTrigger value="operations" className="gap-1.5">
            <ListChecks className="size-3.5" />
            Tüm İşlem Listesi
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profitability" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>12 Aylık Ön Kâr / Zarar Eğrisi</CardTitle>
              <CardDescription>
                Son 12 ay; KDV hariç, TL karşılığı. Ön kâr = net satış − net alış − giderler (stok değişimi dahil
                değildir).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={PROFIT_CHART_CONFIG} className="h-72 w-full">
                <AreaChart data={data.monthlyProfit} accessibilityLayer>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickFormatter={(v: number) => new Intl.NumberFormat("tr-TR", { notation: "compact" }).format(v)}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--color-revenue)"
                    fill="var(--color-revenue)"
                    fillOpacity={0.18}
                  />
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    stroke="var(--color-netProfit)"
                    fill="var(--color-netProfit)"
                    fillOpacity={0.22}
                  />
                </AreaChart>
              </ChartContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Satılan Mal Maliyeti ve Kârlılık Tablosu</CardTitle>
              <ExportToolbar
                title="12 Aylık Kârlılık ve Stok Dengesi"
                fileName="karlilik-raporu"
                enableEmail={false}
                columns={["Dönem", "Satış Hasılatı", "Satılan Mal Maliyeti", "Giderler", "Ön Kâr / Zarar"]}
                rows={data.monthlyProfit.map((r) => [
                  r.month,
                  r.revenue.toFixed(2),
                  r.cogs.toFixed(2),
                  r.expenses.toFixed(2),
                  r.netProfit.toFixed(2),
                ])}
              />
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dönem</TableHead>
                    <TableHead className="text-right">Satış Hasılatı</TableHead>
                    <TableHead className="text-right">Satılan Mal Maliyeti</TableHead>
                    <TableHead className="text-right">Giderler</TableHead>
                    <TableHead className="text-right">Ön Kâr / Zarar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.monthlyProfit.map((row) => (
                    <TableRow key={row.month}>
                      <TableCell className="font-medium">{row.month}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={row.revenue} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={row.cogs} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={row.expenses} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={row.netProfit} tone="auto" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="distribution">
          <Card>
            <CardHeader>
              <CardTitle>Modül & İşlem Türlerine Göre Dağılım</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>İşlem Grubu</TableHead>
                    <TableHead className="text-right">Kayıt Adedi</TableHead>
                    <TableHead className="text-right">Toplam Hacim</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.distributions.map((dist) => (
                    <TableRow key={dist.category}>
                      <TableCell className="font-medium">{dist.category}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{dist.count}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={dist.totalAmount} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vat">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Aylık KDV Özeti</CardTitle>
                <CardDescription>
                  Ön bilgi amaçlıdır, beyanname yerine geçmez: önceki dönem devri, istisnalar ve özel matrahlar dahil
                  değildir. Tevkifatlı satışlarda alıcının beyan ettiği kısım hesaplanan KDV&apos;ye eklenmez.
                </CardDescription>
              </div>
              <ExportToolbar
                title="Aylık KDV Özeti"
                fileName="kdv-ozeti"
                columns={["Ay", "Hesaplanan KDV", "İndirilecek KDV", "2 No'lu KDV", "Ödenecek / (Devreden)"]}
                rows={data.vatRows.map((r) => [
                  r.month,
                  r.outputVat.toFixed(2),
                  r.inputVat.toFixed(2),
                  r.reverseChargeVat.toFixed(2),
                  r.net.toFixed(2),
                ])}
              />
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ay</TableHead>
                    <TableHead className="text-right">Hesaplanan KDV</TableHead>
                    <TableHead className="text-right">İndirilecek KDV</TableHead>
                    <TableHead className="text-right">2 No&apos;lu KDV (sorumlu)</TableHead>
                    <TableHead className="text-right">Ödenecek / (Devreden)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.vatRows.map((r) => (
                    <TableRow key={r.month}>
                      <TableCell className="font-medium">{r.month}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={r.outputVat} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={r.inputVat} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={r.reverseChargeVat} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={r.net} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="operations">
          <Card>
            <CardHeader>
              <CardTitle>Tüm İşlem Listesi</CardTitle>
              <CardDescription>
                Fatura, finans hareketi, gider, üretim ve personel ödemelerinin birleşik listesi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Modül</TableHead>
                    <TableHead>Referans</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.operations.map((op) => (
                    <TableRow key={op.id}>
                      <TableCell className="text-caption font-mono">{op.date}</TableCell>
                      <TableCell>
                        <StatusBadge label={op.module} tone="info" />
                      </TableCell>
                      <TableCell className="text-caption font-mono">{op.reference}</TableCell>
                      <TableCell>{op.description}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={op.amount} tone="auto" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

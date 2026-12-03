"use client";

import { BarChart3, Layers, ListChecks } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

export interface ReportsCenterData {
  dbReady: boolean;
  monthlyProfit: MonthlyProfitRow[];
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
        badge={<StatusBadge label={data.dbReady ? "Canlı Raporlama" : "Önizleme Modu"} tone="info" />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam Stok Maliyet Değeri</CardDescription>
            <CardTitle>
              <MoneyText amount={data.stockValuation} className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Üretim Malzeme Maliyeti</CardDescription>
            <CardTitle>
              <MoneyText amount={data.productionTotalCost} className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Toplam Personel Ödemeleri</CardDescription>
            <CardTitle>
              <MoneyText amount={data.payrollTotal} className="text-xl" />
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
          <TabsTrigger value="operations" className="gap-1.5">
            <ListChecks className="size-3.5" />
            Tüm İşlem Listesi
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profitability" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>12 Aylık Ön Kâr / Zarar Eğrisi</CardTitle>
              <CardDescription>Aylık satış hasılatı, satılan mal maliyeti (SMM) ve net kâr trendi.</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.monthlyProfit}>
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
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Satış"
                    stroke="var(--chart-1)"
                    fill="var(--chart-1)"
                    fillOpacity={0.18}
                  />
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    name="Net Ön Kâr"
                    stroke="var(--chart-2)"
                    fill="var(--chart-2)"
                    fillOpacity={0.22}
                  />
                </AreaChart>
              </ResponsiveContainer>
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
                      <TableCell className="font-mono text-xs">{op.date}</TableCell>
                      <TableCell>
                        <StatusBadge label={op.module} tone="info" />
                      </TableCell>
                      <TableCell className="font-mono text-xs">{op.reference}</TableCell>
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

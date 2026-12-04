"use client";

import { useEffect, useMemo, useState } from "react";

import { ChevronLeft, ChevronRight, Download, Loader2, Pause, Play, Presentation, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { compareRange, type MonthFact } from "@/lib/accounting/reporting";
import { downloadExportFile } from "@/lib/exports/client-download";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

export interface ExecutivePulseData {
  tenantName: string;
  cashBalance: number;
  bankBalance: number;
  chequesDue30Days: number;
  overdueReceivables: number;
  netCounterpartyBalance: number;
  facts: MonthFact[];
}

interface PulseSlide {
  id: string;
  title: string;
  subtitle: string;
  kind: "money" | "count";
  metricValue: number;
  /** Karşılaştırılabilir önceki dönem yoksa null (ör. anlık bakiye). */
  previousValue: number | null;
  comparison: { period: string; current: number; previous: number }[];
}

const CHART_CONFIG = {
  current: { label: "Seçili dönem", color: "var(--chart-1)" },
  previous: { label: "Karşılaştırma dönemi", color: "var(--chart-3)" },
} satisfies ChartConfig;

const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit" }).format(
    new Date(y ?? 0, (m ?? 1) - 1, 1),
  );
};

/** Yerel tarihi yyyy-mm-dd olarak verir (toISOString UTC'ye çevirip günü kaydırabilir). */
const localIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const monthStart = (offset: number) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1);
};

function SlideValue({ slide, size }: { slide: PulseSlide; size: "kpi" | "hero" }) {
  if (slide.kind === "count") {
    return (
      <Typography as="span" variant={size === "hero" ? "pageTitle" : "kpi"} className="tabular-nums">
        {slide.metricValue.toLocaleString("tr-TR")} adet
      </Typography>
    );
  }
  return <MoneyText amount={slide.metricValue} size={size} />;
}

function PreviousValue({ slide }: { slide: PulseSlide }) {
  if (slide.previousValue === null) return <span>Anlık değer</span>;
  const prev =
    slide.kind === "count" ? (
      `${slide.previousValue.toLocaleString("tr-TR")} adet`
    ) : (
      <MoneyText amount={slide.previousValue} />
    );
  const change =
    slide.previousValue === 0
      ? null
      : ((slide.metricValue - slide.previousValue) / Math.abs(slide.previousValue)) * 100;
  return (
    <span>
      Karşılaştırma: {prev}
      {change === null ? null : ` (${change >= 0 ? "+" : ""}${change.toFixed(1)}%)`}
    </span>
  );
}

function ComparisonChart({ slide, className }: { slide: PulseSlide; className: string }) {
  if (slide.comparison.length === 0) {
    return (
      <div className={`text-muted-foreground text-body grid place-items-center ${className}`}>
        Bu gösterge için dönemsel karşılaştırma yok.
      </div>
    );
  }
  return (
    <ChartContainer config={CHART_CONFIG} className={className}>
      <BarChart data={slide.comparison} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(v: number) => new Intl.NumberFormat("tr-TR", { notation: "compact" }).format(v)}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="current" fill="var(--color-current)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="previous" fill="var(--color-previous)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

export function ExecutivePulseView({ data }: { data: ExecutivePulseData }) {
  const themePreset = usePreferencesStore((s) => s.values.theme_preset);
  const [downloadingPptx, setDownloadingPptx] = useState(false);
  const [startDate, setStartDate] = useState(localIsoDate(monthStart(-2)));
  const [endDate, setEndDate] = useState(localIsoDate(new Date()));
  const [compareMonths, setCompareMonths] = useState("3");

  const slides = useMemo<PulseSlide[]>(() => {
    const startKey = startDate.slice(0, 7);
    const endKey = endDate.slice(0, 7);
    const shift = Number(compareMonths);
    const build = (pick: (f: MonthFact) => number) => compareRange(data.facts, startKey, endKey, shift, pick);
    const toRows = (r: ReturnType<typeof build>) =>
      r.rows.map((row) => ({ period: monthLabel(row.key), current: row.current, previous: row.previous }));

    const gross = build((f) => f.sales - f.purchases);
    const sales = build((f) => f.sales);
    const expenses = build((f) => f.expenses);
    const tempo = build((f) => f.invoiceCount);
    return [
      {
        id: "gross-profit",
        title: "Brüt Kâr Özeti",
        subtitle: "KDV hariç net satıştan net alışın düşülmesiyle bulunan ön brüt kâr (TL karşılığı).",
        kind: "money",
        metricValue: gross.current,
        previousValue: gross.previous,
        comparison: toRows(gross),
      },
      {
        id: "net-sales",
        title: "KDV Hariç Satışlar",
        subtitle: "Satış faturalarının KDV hariç toplamı, iadeler düşülmüş.",
        kind: "money",
        metricValue: sales.current,
        previousValue: sales.previous,
        comparison: toRows(sales),
      },
      {
        id: "expenses",
        title: "Şirket Giderleri",
        subtitle: "Kategorize operasyonel giderler (TL).",
        kind: "money",
        metricValue: expenses.current,
        previousValue: expenses.previous,
        comparison: toRows(expenses),
      },
      {
        id: "invoice-tempo",
        title: "Fatura Temposu",
        subtitle: "Dönemde kesilen ve alınan fatura adedi (iptaller hariç).",
        kind: "count",
        metricValue: tempo.current,
        previousValue: tempo.previous,
        comparison: toRows(tempo),
      },
      {
        id: "cari-balance",
        title: "Cari Hesap Dengesi",
        subtitle: "TL carilerin net bakiyesi: pozitif değer alacağımızı, negatif borcumuzu gösterir.",
        kind: "money",
        metricValue: data.netCounterpartyBalance,
        previousValue: null,
        comparison: [],
      },
    ];
  }, [data.facts, data.netCounterpartyBalance, startDate, endDate, compareMonths]);

  const rangeInvalid = startDate > endDate;

  async function handleDownloadPptx() {
    setDownloadingPptx(true);
    try {
      const fmt = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TRY`;
      const fmtSlide = (s: PulseSlide, v: number) =>
        s.kind === "count" ? `${v.toLocaleString("tr-TR")} adet` : fmt(v);
      await downloadExportFile(
        {
          format: "pptx",
          periodLabel: `${startDate} — ${endDate} (${compareMonths} ay öncesiyle karşılaştırmalı)`,
          themeKey: themePreset,
          kpis: [
            { label: "Anlık Nakit Kasa (TL)", value: fmt(data.cashBalance) },
            { label: "Anlık Banka Bakiyesi (TL)", value: fmt(data.bankBalance) },
            { label: "30 Günlük Ödenecek Çek", value: fmt(data.chequesDue30Days) },
            { label: "Vadesi Geçen Alacak", value: fmt(data.overdueReceivables) },
          ],
          slides: slides.map((s) => ({
            title: s.title,
            subtitle: s.subtitle,
            metricValue: fmtSlide(s, s.metricValue),
            previousValue: s.previousValue === null ? "—" : fmtSlide(s, s.previousValue),
            comparison: s.comparison,
          })),
        },
        "firmanin-nabzi-sunum.pptx",
      );
      toast.success("PowerPoint (.pptx) sunumu indirildi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PowerPoint sunumu oluşturulamadı.");
    } finally {
      setDownloadingPptx(false);
    }
  }

  const [presentationOpen, setPresentationOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    if (!presentationOpen || !autoPlay) return;
    const timer = window.setInterval(() => setSlideIndex((prev) => (prev + 1) % slides.length), 6000);
    return () => window.clearInterval(timer);
  }, [presentationOpen, autoPlay, slides.length]);

  useEffect(() => {
    if (!presentationOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresentationOpen(false);
      if (e.key === "ArrowRight") setSlideIndex((prev) => (prev + 1) % slides.length);
      if (e.key === "ArrowLeft") setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentationOpen, slides.length]);

  const currentSlide = slides[slideIndex] ?? slides[0];

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Patron Paneli — İşletmenin Finansal Nabzı"
        description="Anlık nakit ve yükümlülükler; seçtiğiniz dönemin geçmiş dönemle karşılaştırması ve canlı sunum modu."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadPptx}
              disabled={downloadingPptx || rangeInvalid}
            >
              {downloadingPptx ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              PowerPoint (.pptx) İndir
            </Button>
            <Button type="button" size="sm" onClick={() => setPresentationOpen(true)} disabled={rangeInvalid}>
              <Presentation className="size-4" />
              Canlı Sunumu Başlat
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Dönem ve Karşılaştırma</CardTitle>
          <CardDescription>
            Göstergeler seçilen aylar için hesaplanır ve aynı ayların seçtiğiniz kadar önceki karşılığıyla kıyaslanır.
            Tutarlar KDV hariç, TL karşılığıdır.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="pulse-start" className="text-caption">
              Başlangıç
            </Label>
            <Input id="pulse-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pulse-end" className="text-caption">
              Bitiş
            </Label>
            <Input id="pulse-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pulse-compare" className="text-caption">
              Karşılaştırma
            </Label>
            <Select value={compareMonths} onValueChange={setCompareMonths}>
              <SelectTrigger id="pulse-compare" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 ay öncesiyle</SelectItem>
                <SelectItem value="3">3 ay öncesiyle</SelectItem>
                <SelectItem value="6">6 ay öncesiyle</SelectItem>
                <SelectItem value="12">Geçen yılın aynı dönemiyle</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {rangeInvalid ? (
            <p className="text-destructive text-caption md:col-span-3">Başlangıç tarihi bitişten sonra olamaz.</p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Anlık Nakit Kasa (TL)" amount={data.cashBalance} tone="positive" />
        <KpiCard label="Anlık Banka Bakiyesi (TL)" amount={data.bankBalance} tone="positive" />
        <KpiCard label="30 Günlük Ödenecek Çek" amount={-data.chequesDue30Days} tone="negative" />
        <KpiCard label="Vadesi Geçen Alacak" amount={data.overdueReceivables} tone="default" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {slides.map((slide, idx) => (
          <Card key={slide.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
              <div>
                <CardTitle>{slide.title}</CardTitle>
                <CardDescription>{slide.subtitle}</CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSlideIndex(idx);
                  setPresentationOpen(true);
                }}
              >
                Büyüt
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-baseline gap-3">
                <SlideValue slide={slide} size="kpi" />
                <Typography as="span" variant="caption">
                  <PreviousValue slide={slide} />
                </Typography>
              </div>
              <ComparisonChart slide={slide} className="h-52 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>

      {presentationOpen && currentSlide ? (
        <div className="bg-background fixed inset-0 z-50 flex flex-col p-6 md:p-10">
          <div className="border-border flex items-center justify-between border-b pb-4">
            <div>
              <Typography variant="caption">
                {data.tenantName} — Firmanın Nabzı ({startDate} / {endDate}, {compareMonths} ay öncesiyle)
              </Typography>
              <Typography as="h2" variant="pageTitle">
                {currentSlide.title}
              </Typography>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setAutoPlay((v) => !v)}>
                {autoPlay ? <Pause className="size-4" /> : <Play className="size-4" />}
                {autoPlay ? "Duraklat" : "Otomatik"}
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)}
                aria-label="Önceki slayt"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="text-caption font-mono">
                {slideIndex + 1} / {slides.length}
              </span>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                aria-label="Sonraki slayt"
              >
                <ChevronRight className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => setPresentationOpen(false)}
                aria-label="Sunumu kapat"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-center gap-6 py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <Typography variant="lead">{currentSlide.subtitle}</Typography>
              <div className="flex flex-wrap items-baseline gap-4">
                <SlideValue slide={currentSlide} size="hero" />
                <Typography as="span" variant="muted">
                  <PreviousValue slide={currentSlide} />
                </Typography>
              </div>
            </div>
            <ComparisonChart slide={currentSlide} className="h-[55vh] w-full" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  amount,
  tone,
}: {
  label: string;
  amount: number;
  tone: "positive" | "negative" | "default";
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <Typography variant="caption">{label}</Typography>
        <CardTitle>
          <MoneyText amount={amount} tone={tone} size="kpi" />
        </CardTitle>
      </CardHeader>
    </Card>
  );
}

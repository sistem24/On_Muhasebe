"use client";

import { useEffect, useState } from "react";

import { ChevronLeft, ChevronRight, Download, Loader2, Pause, Play, Presentation, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { downloadExportFile } from "@/lib/exports/client-download";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

export interface PulseSlide {
  id: string;
  title: string;
  subtitle: string;
  metricValue: number;
  previousValue: number;
  comparison: Array<{ period: string; current: number; previous: number }>;
}

export interface ExecutivePulseData {
  dbReady: boolean;
  tenantName: string;
  cashBalance: number;
  bankBalance: number;
  chequesDue30Days: number;
  overdueReceivables: number;
  slides: PulseSlide[];
}

export function ExecutivePulseView({ data }: { data: ExecutivePulseData }) {
  const themePreset = usePreferencesStore((s) => s.values.theme_preset);
  const [downloadingPptx, setDownloadingPptx] = useState(false);
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1).toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [compareMonths, setCompareMonths] = useState("3");

  async function handleDownloadPptx() {
    setDownloadingPptx(true);
    try {
      const fmt = (n: number) => `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TRY`;
      await downloadExportFile(
        {
          format: "pptx",
          periodLabel: `${startDate} — ${endDate} (${compareMonths} Ay Karşılaştırmalı)`,
          themeKey: themePreset,
          kpis: [
            { label: "Anlık Nakit Kasa", value: fmt(data.cashBalance) },
            { label: "Anlık Banka Bakiyesi", value: fmt(data.bankBalance) },
            { label: "30 Günlük Ödenecek Çek", value: fmt(data.chequesDue30Days) },
            { label: "Vadesi Geçen Alacak", value: fmt(data.overdueReceivables) },
          ],
          slides: data.slides.map((s) => ({
            title: s.title,
            subtitle: s.subtitle,
            metricValue: fmt(s.metricValue),
            previousValue: fmt(s.previousValue),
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
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % data.slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [presentationOpen, autoPlay, data.slides.length]);

  useEffect(() => {
    if (!presentationOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresentationOpen(false);
      if (e.key === "ArrowRight") setSlideIndex((prev) => (prev + 1) % data.slides.length);
      if (e.key === "ArrowLeft") setSlideIndex((prev) => (prev - 1 + data.slides.length) % data.slides.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentationOpen, data.slides.length]);

  const currentSlide = data.slides[slideIndex] ?? data.slides[0];

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Patron Paneli — İşletmenin Finansal Nabzı"
        description="Tarih aralığına göre nakit, banka, 30 günlük çek yükümlülüğü, vadesi geçen alacaklar ve canlı sunum modu."
        badge={<StatusBadge label={data.dbReady ? "Canlı Veriler" : "Önizleme Modu"} tone="info" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={handleDownloadPptx} disabled={downloadingPptx}>
              {downloadingPptx ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              PowerPoint (.pptx) İndir
            </Button>
            <Button type="button" size="sm" onClick={() => setPresentationOpen(true)}>
              <Presentation className="size-4" />
              Canlı Sunumu Başlat
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Tarih Aralığı & Sunum Karşılaştırma Periyodu</CardTitle>
          <CardDescription>
            PowerPoint (.pptx) dışa aktarımı ve canlı sunum slaytları seçili periyot karşılaştırmasını kullanır.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Başlangıç Tarihi</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Bitiş Tarihi</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Karşılaştırma Periyodu</Label>
            <Select value={compareMonths} onValueChange={setCompareMonths}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 Ay Öncesi ile Karşılaştır</SelectItem>
                <SelectItem value="3">3 Ay Öncesi ile Karşılaştır</SelectItem>
                <SelectItem value="6">6 Ay Öncesi ile Karşılaştır</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="button" variant="outline" className="w-full" onClick={() => setPresentationOpen(true)}>
              Sunum Önizle ({compareMonths} Ay)
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Anlık Nakit Kasa</Typography>
            <CardTitle>
              <MoneyText amount={data.cashBalance} tone="positive" className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Anlık Banka Bakiyesi</Typography>
            <CardTitle>
              <MoneyText amount={data.bankBalance} tone="positive" className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">30 Günlük Ödenecek Çek</Typography>
            <CardTitle>
              <MoneyText amount={-data.chequesDue30Days} tone="negative" className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <Typography variant="caption">Vadesi Geçen Alacak</Typography>
            <CardTitle>
              <MoneyText amount={data.overdueReceivables} tone="default" className="text-xl" />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.slides.map((slide, idx) => (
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
              <div className="flex items-baseline gap-3">
                <MoneyText amount={slide.metricValue} className="text-xl" />
                <Typography variant="caption">
                  Önceki Dönem: <MoneyText amount={slide.previousValue} />
                </Typography>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={slide.comparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="period" stroke="var(--muted-foreground)" fontSize={12} />
                    <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar dataKey="current" name="Güncel Dönem" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="previous" name="Önceki Dönem" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {presentationOpen && currentSlide ? (
        <div className="bg-background fixed inset-0 z-50 flex flex-col p-6 md:p-10">
          <div className="border-border flex items-center justify-between border-b pb-4">
            <div>
              <Typography variant="caption">
                {data.tenantName} — Firmanın Nabzı ({startDate} / {endDate})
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
                onClick={() => setSlideIndex((prev) => (prev - 1 + data.slides.length) % data.slides.length)}
                aria-label="Önceki slayt"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="font-mono text-xs">
                {slideIndex + 1} / {data.slides.length}
              </span>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => setSlideIndex((prev) => (prev + 1) % data.slides.length)}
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
              <div className="flex items-baseline gap-4">
                <MoneyText amount={currentSlide.metricValue} className="text-3xl" />
                <Typography variant="muted">
                  Önceki: <MoneyText amount={currentSlide.previousValue} />
                </Typography>
              </div>
            </div>
            <div className="h-[55vh] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={currentSlide.comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="period" stroke="var(--muted-foreground)" fontSize={14} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={14} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Bar dataKey="current" name="Güncel Dönem" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="previous" name="Önceki Dönem" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

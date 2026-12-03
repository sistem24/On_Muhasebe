import PptxGenJS from "pptxgenjs";

import { getExportThemeTokens } from "@/lib/theme/export-tokens";

export interface ExecutivePptxOptions {
  companyName: string;
  periodLabel: string;
  themeKey?: string;
  kpis: Array<{ label: string; value: string }>;
  slides: Array<{
    title: string;
    subtitle: string;
    metricValue: string;
    previousValue: string;
    comparison: Array<{ period: string; current: number; previous: number }>;
  }>;
}

export async function generateExecutivePptxBuffer(options: ExecutivePptxOptions): Promise<Buffer> {
  const tokens = getExportThemeTokens(options.themeKey);
  const primary = tokens.primary.replace("#", "");
  const text = tokens.text.replace("#", "");
  const muted = tokens.muted.replace("#", "");
  const surface = tokens.surface.replace("#", "");

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = `${options.companyName} — Firmanın Nabzı`;

  // 1. Kapak Slaytı
  const cover = pptx.addSlide();
  cover.background = { color: primary };
  cover.addText(options.companyName, {
    x: 0.8,
    y: 1.8,
    w: 11.5,
    h: 0.9,
    fontSize: 34,
    bold: true,
    color: "FFFFFF",
  });
  cover.addText("Yönetici Finansal Analiz Sunumu — Firmanın Nabzı", {
    x: 0.8,
    y: 2.8,
    w: 11.5,
    h: 0.6,
    fontSize: 20,
    color: "E2E8F0",
  });
  cover.addText(`Dönem: ${options.periodLabel}`, {
    x: 0.8,
    y: 3.6,
    w: 11.5,
    h: 0.5,
    fontSize: 14,
    color: "CBD5E1",
  });

  // 2. Anlık Göstergeler Slaytı
  const kpiSlide = pptx.addSlide();
  kpiSlide.background = { color: surface };
  kpiSlide.addText("Anlık Finansal Göstergeler", {
    x: 0.6,
    y: 0.4,
    w: 12,
    h: 0.6,
    fontSize: 24,
    bold: true,
    color: text,
  });

  options.kpis.slice(0, 4).forEach((kpi, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = 0.6 + col * 6.1;
    const y = 1.4 + row * 2.5;
    kpiSlide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: 5.8,
      h: 2.1,
      fill: { color: "FFFFFF" },
      line: { color: primary, width: 1.2 },
    });
    kpiSlide.addText(kpi.label, { x: x + 0.3, y: y + 0.3, w: 5.2, h: 0.4, fontSize: 14, color: muted });
    kpiSlide.addText(kpi.value, {
      x: x + 0.3,
      y: y + 0.9,
      w: 5.2,
      h: 0.7,
      fontSize: 26,
      bold: true,
      color: primary,
    });
  });

  // 3. Karşılaştırmalı Slaytlar
  for (const s of options.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addText(s.title, { x: 0.6, y: 0.4, w: 12, h: 0.6, fontSize: 24, bold: true, color: text });
    slide.addText(s.subtitle, { x: 0.6, y: 1.0, w: 12, h: 0.4, fontSize: 13, color: muted });
    slide.addText(`Güncel: ${s.metricValue}   |   Önceki Dönem: ${s.previousValue}`, {
      x: 0.6,
      y: 1.55,
      w: 12,
      h: 0.45,
      fontSize: 16,
      bold: true,
      color: primary,
    });

    const tableRows: PptxGenJS.TableRow[] = [
      [
        { text: "Periyot", options: { bold: true, fill: { color: primary }, color: "FFFFFF" } },
        { text: "Güncel Dönem", options: { bold: true, fill: { color: primary }, color: "FFFFFF" } },
        { text: "Önceki Dönem", options: { bold: true, fill: { color: primary }, color: "FFFFFF" } },
      ],
      ...s.comparison.map((c) => [
        { text: c.period },
        { text: c.current.toLocaleString("tr-TR", { minimumFractionDigits: 2 }) },
        { text: c.previous.toLocaleString("tr-TR", { minimumFractionDigits: 2 }) },
      ]),
    ];

    slide.addTable(tableRows, {
      x: 0.6,
      y: 2.3,
      w: 12,
      border: { pt: 0.5, color: "CBD5E1" },
      fontSize: 12,
    });
  }

  const output = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  return output;
}

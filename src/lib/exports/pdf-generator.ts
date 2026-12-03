import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { getExportThemeTokens } from "@/lib/theme/export-tokens";

export interface PdfTableExportOptions {
  title: string;
  subtitle?: string;
  companyName: string;
  themeKey?: string;
  orientation?: "portrait" | "landscape";
  paperSize?: "a4" | "a5" | "letter";
  columns: string[];
  rows: string[][];
  summaryLines?: Array<{ label: string; value: string }>;
}

function normalizePdfText(text: string): string {
  const map: Record<string, string> = {
    ç: "c",
    Ç: "C",
    ğ: "g",
    Ğ: "G",
    ı: "i",
    İ: "I",
    ö: "o",
    Ö: "O",
    ş: "s",
    Ş: "S",
    ü: "u",
    Ü: "U",
  };
  return text.replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => map[ch] ?? ch);
}

export function generateTablePdfBuffer(options: PdfTableExportOptions): Buffer {
  const tokens = getExportThemeTokens(options.themeKey);
  const doc = new jsPDF({
    orientation: options.orientation ?? "portrait",
    unit: "pt",
    format: options.paperSize ?? "a4",
  });

  doc.setFillColor(tokens.primary);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, "F");

  doc.setTextColor("#FFFFFF");
  doc.setFontSize(14);
  doc.text(normalizePdfText(options.companyName), 32, 26);

  doc.setFontSize(10);
  doc.text(normalizePdfText(options.title), 32, 42);

  if (options.subtitle) {
    doc.setTextColor(tokens.muted);
    doc.setFontSize(9);
    doc.text(normalizePdfText(options.subtitle), 32, 74);
  }

  autoTable(doc, {
    startY: options.subtitle ? 86 : 72,
    head: [options.columns.map((c) => normalizePdfText(c))],
    body: options.rows.map((r) => r.map((cell) => normalizePdfText(cell))),
    theme: "grid",
    headStyles: {
      fillColor: tokens.primary,
      textColor: "#FFFFFF",
      fontSize: 9,
    },
    styles: {
      fontSize: 8.5,
      textColor: tokens.text,
      lineColor: tokens.border,
    },
    alternateRowStyles: {
      fillColor: tokens.surface,
    },
  });

  if (options.summaryLines && options.summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 140;
    let y = finalY + 20;
    doc.setFontSize(10);
    doc.setTextColor(tokens.text);
    for (const line of options.summaryLines) {
      doc.text(`${normalizePdfText(line.label)}: ${normalizePdfText(line.value)}`, 32, y);
      y += 16;
    }
  }

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

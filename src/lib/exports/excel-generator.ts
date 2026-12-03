import ExcelJS from "exceljs";

import { getExportThemeTokens } from "@/lib/theme/export-tokens";

export interface ExcelTableExportOptions {
  sheetName: string;
  title: string;
  companyName: string;
  themeKey?: string;
  columns: string[];
  rows: string[][];
}

export async function generateExcelBuffer(options: ExcelTableExportOptions): Promise<Buffer> {
  const tokens = getExportThemeTokens(options.themeKey);
  const primaryHex = tokens.primary.replace("#", "FF");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = options.companyName;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(options.sheetName.slice(0, 31));

  const titleRow = sheet.addRow([`${options.companyName} — ${options.title}`]);
  titleRow.font = { bold: true, size: 13 };
  sheet.addRow([]);

  const headerRow = sheet.addRow(options.columns);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: primaryHex },
    };
  });

  for (const row of options.rows) {
    sheet.addRow(row);
  }

  for (const col of sheet.columns) {
    let maxLen = 14;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const len = String(cell.value ?? "").length;
      if (len > maxLen) maxLen = Math.min(len + 4, 48);
    });
    col.width = maxLen;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

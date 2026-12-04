import { z } from "zod";

/** İçe aktarma sınırları: tek seferde en fazla 2.000 satır ve 512 KB metin. */
export const CSV_MAX_BYTES = 512 * 1024;
export const CSV_MAX_ROWS = 2000;

/** Noktalı virgül ya da virgülle ayrılmış basit CSV; tırnaklı hücreleri ve ayraç içeren tırnakları destekler. */
export function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const delimiter = detectDelimiter(lines[0] ?? "");
  return lines.map((line) => splitLine(line, delimiter));
}

function detectDelimiter(header: string): ";" | "," {
  // Türkçe Excel noktalı virgül kullanır; virgül ondalık ayracı olabileceği için öncelik ';'
  return header.includes(";") ? ";" : ",";
}

function splitLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Türkçe ya da uluslararası biçimdeki sayıyı çözer: "1.234,56" → 1234.56, "1234.5" → 1234.5, "" → 0.
 * Geçersiz değer için null döner.
 */
export function parseLocaleNumber(raw: string | undefined): number | null {
  const value = (raw ?? "").replace(/\s|₺|TL/gi, "");
  if (value === "") return 0;
  const normalized = value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

const codeSchema = z
  .string()
  .trim()
  .min(1, "Kod zorunludur.")
  .max(32, "Kod en fazla 32 karakter olabilir.")
  .regex(/^[\p{L}\p{N}._-]+$/u, "Kod yalnızca harf, rakam, nokta, tire ve alt çizgi içerebilir.")
  .transform((v) => v.toLocaleUpperCase("tr-TR"));
const nameSchema = z
  .string()
  .trim()
  .min(1, "Ad/unvan zorunludur.")
  .max(200, "Ad/unvan en fazla 200 karakter olabilir.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

export const counterpartyRowSchema = z.object({
  code: codeSchema,
  name: nameSchema,
  type: z.enum(["CUSTOMER", "SUPPLIER", "BOTH"]).catch("CUSTOMER"),
  email: z.union([z.literal("").transform(() => null), z.email("Geçersiz e-posta.")]),
  phone: optionalText(32),
});

export const productRowSchema = z.object({
  code: codeSchema,
  name: nameSchema,
  kind: z.enum(["COMMERCIAL_GOOD", "RAW_MATERIAL", "FINISHED_GOOD", "SERVICE"]).catch("COMMERCIAL_GOOD"),
  unit: optionalText(16).transform((v) => v ?? "Adet"),
  purchasePrice: z.number({ error: "Alış fiyatı sayı olmalıdır." }).min(0, "Alış fiyatı negatif olamaz.").max(1e12),
  salePrice: z.number({ error: "Satış fiyatı sayı olmalıdır." }).min(0, "Satış fiyatı negatif olamaz.").max(1e12),
});

export type CounterpartyRow = z.infer<typeof counterpartyRowSchema>;
export type ProductRow = z.infer<typeof productRowSchema>;

export interface RowError {
  line: number;
  message: string;
}

/** Başlık satırını (ilk hücresinde "kod" geçen) atlar; satır numaraları dosyadaki gerçek satırdır. */
export function dataRowsOf(rows: string[][]): { line: number; cells: string[] }[] {
  const hasHeader = (rows[0]?.[0] ?? "").toLocaleLowerCase("tr-TR").includes("kod");
  return rows.slice(hasHeader ? 1 : 0).map((cells, i) => ({ line: i + (hasHeader ? 2 : 1), cells }));
}

export function parseCounterpartyRow(cells: string[]) {
  const [code = "", name = "", type = "", email = "", phone = ""] = cells;
  return counterpartyRowSchema.safeParse({ code, name, type: type.toUpperCase(), email, phone });
}

export function parseProductRow(cells: string[]) {
  const [code = "", name = "", kind = "", unit = "", purchase, sale] = cells;
  const purchasePrice = parseLocaleNumber(purchase);
  const salePrice = parseLocaleNumber(sale);
  return productRowSchema.safeParse({
    code,
    name,
    kind: kind.toUpperCase(),
    unit,
    purchasePrice: purchasePrice ?? Number.NaN,
    salePrice: salePrice ?? Number.NaN,
  });
}

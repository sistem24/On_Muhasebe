import Decimal from "decimal.js-light";

/**
 * Para ve miktar hesapları için tek ondalık katmanı. JS `number` (float) ile para hesaplanmaz.
 * Tutarlar 2, birim fiyat ve miktarlar 4 haneye "yarım yukarı" (ROUND_HALF_UP) yuvarlanır — e-Fatura ile aynı kural.
 */
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type DecimalValue = InstanceType<typeof D>;
export type Numeric = DecimalValue | number | string | { toString(): string };

export function dec(value: Numeric | null | undefined): DecimalValue {
  if (value === null || value === undefined || value === "") return new D(0);
  if (value instanceof D) return value;
  return new D(typeof value === "number" || typeof value === "string" ? value : value.toString());
}

/** Tutar: 2 hane. */
export function money(value: Numeric): DecimalValue {
  return dec(value).toDecimalPlaces(2, D.ROUND_HALF_UP);
}

/** Birim fiyat / miktar / kur: 4 hane. */
export function qty(value: Numeric): DecimalValue {
  return dec(value).toDecimalPlaces(4, D.ROUND_HALF_UP);
}

export function sum(values: Numeric[]): DecimalValue {
  return values.reduce<DecimalValue>((acc, v) => acc.plus(dec(v)), new D(0));
}

/** Veritabanına ve JSON'a yazmak için: "1234.50" biçiminde dize (Prisma Decimal alanları dize kabul eder). */
export function toDbString(value: Numeric, places = 2): string {
  return dec(value).toFixed(places);
}

/** Yalnızca gösterim/grafik için sayıya çevirir; hesapta kullanılmaz. */
export function toNumber(value: Numeric): number {
  return dec(value).toNumber();
}

export { D as Decimal };

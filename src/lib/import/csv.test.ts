import { describe, expect, it } from "vitest";

import { dataRowsOf, parseCounterpartyRow, parseCsv, parseLocaleNumber, parseProductRow } from "./csv";

describe("parseLocaleNumber", () => {
  it("Türkçe ve uluslararası biçimleri çözer", () => {
    expect(parseLocaleNumber("1.234,56")).toBe(1234.56);
    expect(parseLocaleNumber("1234.5")).toBe(1234.5);
    expect(parseLocaleNumber("12,5 TL")).toBe(12.5);
    expect(parseLocaleNumber("")).toBe(0);
    expect(parseLocaleNumber("abc")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("noktalı virgülü, tırnaklı hücreyi ve başlığı işler", () => {
    const rows = dataRowsOf(parseCsv('kod;ad;tür\nC-1;"Kara; Ticaret ""A.Ş.""";CUSTOMER\n\nC-2;Beta;SUPPLIER'));
    expect(rows).toEqual([
      { line: 2, cells: ["C-1", 'Kara; Ticaret "A.Ş."', "CUSTOMER"] },
      { line: 3, cells: ["C-2", "Beta", "SUPPLIER"] },
    ]);
  });
});

describe("satır doğrulama", () => {
  it("cari kodu büyük harfe çevirir, geçersiz e-postayı reddeder", () => {
    const ok = parseCounterpartyRow(["c-10", "Firma", "supplier", "", ""]);
    expect(ok.success && ok.data).toMatchObject({ code: "C-10", type: "SUPPLIER", email: null, phone: null });
    expect(parseCounterpartyRow(["C-11", "Firma", "", "bozuk", ""]).success).toBe(false);
  });

  it("negatif ya da sayı olmayan fiyatı reddeder", () => {
    expect(parseProductRow(["S-1", "Vida", "", "", "1.250,50", "2000"]).success).toBe(true);
    expect(parseProductRow(["S-1", "Vida", "", "", "-5", "10"]).success).toBe(false);
    expect(parseProductRow(["S-1", "Vida", "", "", "x", "10"]).success).toBe(false);
  });
});

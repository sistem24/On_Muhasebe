import { describe, expect, it } from "vitest";

import {
  amountInCounterpartyCurrency,
  calculateInvoice,
  calculateLine,
  counterpartyDirection,
  InvoiceCalcError,
  stockDirection,
} from "./invoice-calc";

const s = (v: { toFixed(dp: number): string }) => v.toFixed(2);

describe("calculateLine", () => {
  it("iskonto ve KDV'yi satır bazında 2 haneye yuvarlar", () => {
    const line = calculateLine({ quantity: 3, unitPrice: "33.3333", discountRate: 10, vatRate: 20 });
    expect(s(line.gross)).toBe("100.00"); // 99.9999 → 100.00
    expect(s(line.discount)).toBe("10.00");
    expect(s(line.net)).toBe("90.00");
    expect(s(line.vat)).toBe("18.00");
    expect(s(line.lineTotal)).toBe("108.00");
  });

  it("float hatası üretmez (0.1 + 0.2 sınıfı)", () => {
    const line = calculateLine({ quantity: "0.1", unitPrice: "0.2", vatRate: 0 });
    expect(line.gross.toFixed(4)).toBe("0.0200");
  });

  it("yarım kuruşu yukarı yuvarlar (ROUND_HALF_UP)", () => {
    const line = calculateLine({ quantity: 1, unitPrice: "10.125", vatRate: 0 });
    expect(s(line.gross)).toBe("10.13");
  });

  it("tevkifatı hesaplanan KDV üzerinden onda bir oranında ayırır", () => {
    const line = calculateLine({ quantity: 1, unitPrice: 1000, vatRate: 20, withholdingTenths: 5 });
    expect(s(line.vat)).toBe("200.00");
    expect(s(line.withheldVat)).toBe("100.00");
    expect(s(line.lineTotal)).toBe("1200.00");
  });

  it("geçersiz girdileri reddeder", () => {
    expect(() => calculateLine({ quantity: 0, unitPrice: 1, vatRate: 20 })).toThrow(InvoiceCalcError);
    expect(() => calculateLine({ quantity: 1, unitPrice: -1, vatRate: 20 })).toThrow(InvoiceCalcError);
    expect(() => calculateLine({ quantity: 1, unitPrice: 1, vatRate: 20, discountRate: 101 })).toThrow(
      InvoiceCalcError,
    );
    expect(() => calculateLine({ quantity: 1, unitPrice: 1, vatRate: 20, withholdingTenths: 11 })).toThrow(
      InvoiceCalcError,
    );
  });
});

describe("calculateInvoice", () => {
  it("toplamlar yuvarlanmış satırların toplamıdır ve ödenecek = genel toplam − tevkifat", () => {
    const { totals } = calculateInvoice([
      { quantity: 2, unitPrice: "149.99", discountRate: 5, vatRate: 20 },
      { quantity: 1, unitPrice: 5000, vatRate: 20, withholdingTenths: 9 },
      { quantity: "1.5", unitPrice: 80, vatRate: 1 },
    ]);
    // Satır 1: brüt 299.98, iskonto 15.00 (14.999→15.00), net 284.98, KDV 57.00 (56.996)
    // Satır 2: net 5000, KDV 1000, tevkifat 900
    // Satır 3: net 120, KDV 1.20
    expect(s(totals.subtotal)).toBe("5419.98");
    expect(s(totals.discountTotal)).toBe("15.00");
    expect(s(totals.netTotal)).toBe("5404.98");
    expect(s(totals.vatTotal)).toBe("1058.20");
    expect(s(totals.withholdingTotal)).toBe("900.00");
    expect(s(totals.grandTotal)).toBe("6463.18");
    expect(s(totals.payableTotal)).toBe("5563.18");
  });

  it("boş faturayı reddeder", () => {
    expect(() => calculateInvoice([])).toThrow(InvoiceCalcError);
  });
});

describe("yön kuralları", () => {
  it("stok: satış ve alış iadesi düşer", () => {
    expect(stockDirection("SALES")).toBe(-1);
    expect(stockDirection("PURCHASE_RETURN")).toBe(-1);
    expect(stockDirection("PURCHASE")).toBe(1);
    expect(stockDirection("SALES_RETURN")).toBe(1);
  });

  it("cari: satış alacağı artırır, alış azaltır", () => {
    expect(counterpartyDirection("SALES")).toBe(1);
    expect(counterpartyDirection("PURCHASE")).toBe(-1);
    expect(counterpartyDirection("SALES_RETURN")).toBe(-1);
    expect(counterpartyDirection("PURCHASE_RETURN")).toBe(1);
  });
});

describe("amountInCounterpartyCurrency", () => {
  it("aynı para biriminde olduğu gibi döner", () => {
    expect(s(amountInCounterpartyCurrency("100.50", "USD", "USD", 1))).toBe("100.50");
  });

  it("TL cariye dövizli fatura kurla çevrilir", () => {
    expect(s(amountInCounterpartyCurrency(1000, "USD", "TRY", "34.5678"))).toBe("34567.80");
  });

  it("kur yoksa ve çapraz dövizde hata verir", () => {
    expect(() => amountInCounterpartyCurrency(1000, "USD", "TRY", 0)).toThrow(InvoiceCalcError);
    expect(() => amountInCounterpartyCurrency(1000, "USD", "EUR", 1)).toThrow(InvoiceCalcError);
  });
});

import { describe, expect, it } from "vitest";

import { compareRange, monthlySeries, type ReportInvoice, summarizeInvoices, vatSummary } from "./reporting";

const inv = (p: Partial<ReportInvoice>): ReportInvoice => ({
  type: "SALES",
  status: "POSTED",
  issueDate: new Date("2026-12-01"),
  subtotal: 0,
  discountTotal: 0,
  exchangeRate: 1,
  ...p,
});

describe("summarizeInvoices", () => {
  it("KDV hariç, TL karşılığı; iadeleri düşer, iptal ve taslağı saymaz", () => {
    const { netSales, netPurchases } = summarizeInvoices([
      inv({ subtotal: 1000, discountTotal: 100 }), // 900
      inv({ subtotal: 100, exchangeRate: "35" }), // USD → 3500
      inv({ type: "SALES_RETURN", subtotal: 200 }), // −200
      inv({ type: "PURCHASE", subtotal: 500 }), // 500
      inv({ type: "PURCHASE_RETURN", subtotal: 50 }), // −50
      inv({ status: "CANCELLED", subtotal: 9999 }),
      inv({ status: "DRAFT", subtotal: 9999 }),
    ]);
    expect(netSales.toFixed(2)).toBe("4200.00");
    expect(netPurchases.toFixed(2)).toBe("450.00");
  });
});

describe("monthlySeries", () => {
  it("son N ayı kronolojik, boş aylarla ve yıl geçişinde yıllı etiketle döner", () => {
    const series = monthlySeries(
      [
        inv({ issueDate: new Date("2026-11-15"), subtotal: 100 }),
        inv({ issueDate: new Date("2027-01-10"), type: "PURCHASE", subtotal: 40 }),
        inv({ issueDate: new Date("2025-11-15"), subtotal: 999 }), // pencere dışı
      ],
      3,
      new Date("2027-01-20"),
    );
    expect(series.map((p) => p.key)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(series.map((p) => p.sales)).toEqual([100, 0, 0]);
    expect(series.map((p) => p.purchases)).toEqual([0, 0, 40]);
    expect(series[0]?.label).toMatch(/26/);
  });
});

describe("compareRange", () => {
  const facts = [
    { key: "2026-01", sales: 100, purchases: 40, expenses: 5, invoiceCount: 2 },
    { key: "2026-02", sales: 200, purchases: 50, expenses: 5, invoiceCount: 3 },
    { key: "2026-04", sales: 300, purchases: 60, expenses: 5, invoiceCount: 4 },
    { key: "2026-05", sales: 400, purchases: 70, expenses: 5, invoiceCount: 5 },
  ];
  it("seçilen aralığı N ay önceki aralıkla ay ay karşılaştırır (boş aylar 0)", () => {
    const r = compareRange(facts, "2026-04", "2026-06", 3, (f) => f.sales);
    expect(r.rows.map((x) => x.key)).toEqual(["2026-04", "2026-05", "2026-06"]);
    expect(r.rows.map((x) => x.previous)).toEqual([100, 200, 0]);
    expect(r.current).toBe(700);
    expect(r.previous).toBe(300);
  });
  it("yıl geçişinde ay kaydırma doğru çalışır", () => {
    const r = compareRange(facts, "2027-01", "2027-02", 12, (f) => f.invoiceCount);
    expect(r.previous).toBe(5);
  });
});

describe("vatSummary", () => {
  const base = { status: "POSTED", issueDate: new Date("2026-12-10"), withholdingTotal: 0, exchangeRate: 1 };
  it("hesaplanan, indirilecek, 2 no'lu ve net KDV'yi ayırır; dönem dışını ve iptali saymaz", () => {
    const r = vatSummary(
      [
        { ...base, type: "SALES", vatTotal: 2900, withholdingTotal: 150 }, // 2750 hesaplanan, 150 alıcıda
        { ...base, type: "SALES", vatTotal: 100, exchangeRate: "35" }, // USD → 3500
        { ...base, type: "PURCHASE_RETURN", vatTotal: 50 },
        { ...base, type: "PURCHASE", vatTotal: 1000, withholdingTotal: 500 }, // 1000 indirilecek, 500 sorumlu
        { ...base, type: "SALES_RETURN", vatTotal: 200 },
        { ...base, type: "SALES", vatTotal: 9999, status: "CANCELLED" },
        { ...base, type: "SALES", vatTotal: 9999, issueDate: new Date("2026-11-30") },
      ],
      new Date("2026-12-01"),
      new Date("2026-12-31"),
    );
    expect(r.outputVat.toFixed(2)).toBe("6300.00");
    expect(r.inputVat.toFixed(2)).toBe("1200.00");
    expect(r.reverseChargeVat.toFixed(2)).toBe("500.00");
    expect(r.withheldBySales.toFixed(2)).toBe("150.00");
    expect(r.net.toFixed(2)).toBe("5100.00");
  });
});

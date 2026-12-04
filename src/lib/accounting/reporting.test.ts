import { describe, expect, it } from "vitest";

import { monthlySeries, type ReportInvoice, summarizeInvoices } from "./reporting";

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

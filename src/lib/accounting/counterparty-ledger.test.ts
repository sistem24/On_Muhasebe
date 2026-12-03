import { describe, expect, it } from "vitest";

import { ageOpenItems, buildStatement, remainingInCounterpartyCurrency } from "./counterparty-ledger";

const s = (v: { toFixed(dp: number): string }) => v.toFixed(2);

describe("buildStatement", () => {
  it("kayıtları tarihe göre birleştirir, aynı günde önce faturayı yazar ve yürüyen bakiyeyi hesaplar", () => {
    const rows = buildStatement(
      [
        {
          id: "t1",
          date: new Date("2026-03-05"),
          order: 1,
          documentNo: "EFT",
          description: "Tahsilat",
          debit: 0,
          credit: 400,
        },
        {
          id: "i2",
          date: new Date("2026-03-10"),
          order: 0,
          documentNo: "F2",
          description: "Satış",
          debit: "250.50",
          credit: 0,
        },
        {
          id: "i1",
          date: new Date("2026-03-05"),
          order: 0,
          documentNo: "F1",
          description: "Satış",
          debit: 1000,
          credit: 0,
        },
      ],
      "100",
    );
    expect(rows.map((r) => r.id)).toEqual(["i1", "t1", "i2"]);
    expect(rows.map((r) => s(r.balance))).toEqual(["1100.00", "700.00", "950.50"]);
  });
});

describe("ageOpenItems", () => {
  const asOf = new Date("2026-12-04");
  it("vade gecikmesine göre kovalara ayırır", () => {
    const aging = ageOpenItems(
      [
        { dueDate: new Date("2026-12-20"), issueDate: new Date("2026-12-01"), remaining: 100 }, // vadesi gelmedi
        { dueDate: new Date("2026-12-04"), issueDate: new Date("2026-11-01"), remaining: 50 }, // bugün: gecikmemiş
        { dueDate: new Date("2026-11-20"), issueDate: new Date("2026-10-01"), remaining: 200 }, // 14 gün
        { dueDate: new Date("2026-10-20"), issueDate: new Date("2026-09-01"), remaining: 300 }, // 45 gün
        { dueDate: new Date("2026-09-20"), issueDate: new Date("2026-08-01"), remaining: 400 }, // 75 gün
        { dueDate: null, issueDate: new Date("2026-06-01"), remaining: 500 }, // vadesiz: düzenleme tarihi, 186 gün
        { dueDate: null, issueDate: new Date("2026-06-01"), remaining: 0 }, // kapanmış
      ],
      asOf,
    );
    expect(s(aging.notDue)).toBe("150.00");
    expect(s(aging.days1to30)).toBe("200.00");
    expect(s(aging.days31to60)).toBe("300.00");
    expect(s(aging.days61to90)).toBe("400.00");
    expect(s(aging.over90)).toBe("500.00");
    expect(s(aging.overdue)).toBe("1400.00");
    expect(s(aging.total)).toBe("1550.00");
  });
});

describe("remainingInCounterpartyCurrency", () => {
  it("dövizli faturanın TL cariye kalanını tahsilat oranıyla çevirir", () => {
    // 1000 USD ödenecek, 35 kurla 35000 TL cariye yansıdı, 250 USD tahsil edildi → %75 kaldı
    expect(s(remainingInCounterpartyCurrency({ counterpartyAmount: 35000, payableTotal: 1000, paidAmount: 250 }))).toBe(
      "26250.00",
    );
  });
  it("tamamen ödenmiş ya da sıfır tutarlı faturada 0 döner", () => {
    expect(s(remainingInCounterpartyCurrency({ counterpartyAmount: 500, payableTotal: 500, paidAmount: 500 }))).toBe(
      "0.00",
    );
    expect(s(remainingInCounterpartyCurrency({ counterpartyAmount: 0, payableTotal: 0, paidAmount: 0 }))).toBe("0.00");
  });
});

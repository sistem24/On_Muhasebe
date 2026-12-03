import { describe, expect, it } from "vitest";

import { InvoiceStatus } from "@/generated/prisma/client";

import { isIssuedByUs } from "./invoice-calc";
import { AccountingError, applyPaymentToInvoice, formatInvoiceNumber, revertPaymentOnInvoice } from "./invoice-posting";

describe("formatInvoiceNumber", () => {
  it("GİB biçiminde 16 karakter üretir: seri(3) + yıl(4) + sıra(9)", () => {
    const n = formatInvoiceNumber("FTR", 2026, 42);
    expect(n).toBe("FTR2026000000042");
    expect(n).toHaveLength(16);
  });
});

describe("isIssuedByUs", () => {
  it("satış ve alış iadesini biz düzenleriz; alış ve satış iadesi karşı taraftan gelir", () => {
    expect(isIssuedByUs("SALES")).toBe(true);
    expect(isIssuedByUs("PURCHASE_RETURN")).toBe(true);
    expect(isIssuedByUs("PURCHASE")).toBe(false);
    expect(isIssuedByUs("SALES_RETURN")).toBe(false);
  });
});

describe("applyPaymentToInvoice", () => {
  const open = { status: InvoiceStatus.POSTED, paidAmount: "0", payableTotal: "1000.00" };

  it("kısmi ödemede durum PARTIAL_PAID olur", () => {
    expect(applyPaymentToInvoice(open, 400)).toEqual({ paidAmount: "400.00", status: InvoiceStatus.PARTIAL_PAID });
  });

  it("kalan tutar kadar ödemede fatura kapanır (tevkifatlı ödenecek tutar esas alınır)", () => {
    const partial = { ...open, status: InvoiceStatus.PARTIAL_PAID, paidAmount: "400.00" };
    expect(applyPaymentToInvoice(partial, "600")).toEqual({ paidAmount: "1000.00", status: InvoiceStatus.PAID });
  });

  it("fazla tahsilatı, iptal ve taslak faturayı reddeder", () => {
    expect(() => applyPaymentToInvoice(open, "1000.01")).toThrow(AccountingError);
    expect(() => applyPaymentToInvoice({ ...open, status: InvoiceStatus.CANCELLED }, 1)).toThrow(AccountingError);
    expect(() => applyPaymentToInvoice({ ...open, status: InvoiceStatus.DRAFT }, 1)).toThrow(AccountingError);
  });
});

describe("revertPaymentOnInvoice", () => {
  it("ters kayıtta ödenen tutar düşer, durum geri açılır", () => {
    expect(revertPaymentOnInvoice({ status: InvoiceStatus.PAID, paidAmount: "1000.00" }, "1000")).toEqual({
      paidAmount: "0.00",
      status: InvoiceStatus.POSTED,
    });
    expect(revertPaymentOnInvoice({ status: InvoiceStatus.PAID, paidAmount: "1000.00" }, "250")).toEqual({
      paidAmount: "750.00",
      status: InvoiceStatus.PARTIAL_PAID,
    });
  });
});

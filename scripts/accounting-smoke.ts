/**
 * Muhasebe çekirdeği duman testi: gerçek veritabanında tek transaction içinde çalışır ve sonunda GERİ ALINIR.
 * Kullanım: npx tsx --tsconfig tsconfig.json scripts/accounting-smoke.ts
 */
import "dotenv/config";

import { registerCheque, transitionCheque } from "../src/lib/accounting/cheques";
import {
  AccountingError,
  applyPaymentToInvoice,
  cancelInvoice,
  postInvoice,
} from "../src/lib/accounting/invoice-posting";
import { dec } from "../src/lib/accounting/money";
import { adjustTreasury } from "../src/lib/accounting/treasury";
import { prisma } from "../src/lib/prisma";

class Rollback extends Error {}

function check(label: string, condition: boolean, detail = "") {
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) process.exitCode = 1;
}

async function main() {
  const tenant = await prisma.tenant.findFirst({ where: { slug: "demo-kobi" } });
  if (!tenant) throw new Error("Demo firma yok: önce npm run db:seed");
  const tenantId = tenant.id;

  try {
    await prisma.$transaction(async (tx) => {
      const usdCustomer = await tx.counterparty.create({
        data: { tenantId, code: "SMK-USD", name: "Smoke USD Müşteri", currency: "USD" },
      });
      const tryCustomer = await tx.counterparty.create({
        data: { tenantId, code: "SMK-TRY", name: "Smoke TL Müşteri", currency: "TRY" },
      });
      const product = await tx.product.create({
        data: { tenantId, code: "SMK-1", name: "Smoke Ürün", stockQuantity: 10, salePrice: 100, vatRate: 20 },
      });
      const service = await tx.product.create({
        data: { tenantId, code: "SMK-2", name: "Smoke Hizmet", kind: "SERVICE", salePrice: 1000, vatRate: 20 },
      });

      // 1) TL cariye USD fatura: tevkifatlı hizmet + ürün, kur 35
      const first = await postInvoice(tx, {
        tenantId,
        kind: "SALES",
        counterpartyId: tryCustomer.id,
        issueDate: new Date("2026-12-04"),
        currency: "USD",
        exchangeRate: "35",
        lines: [
          { productId: product.id, quantity: 3, unitPrice: 100, vatRate: 20 },
          { productId: service.id, quantity: 1, unitPrice: 1000, vatRate: 20, withholdingTenths: 5 },
        ],
      });
      check(
        "Seri numarası GİB biçiminde",
        /^[A-Z0-9]{3}2026\d{9}$/.test(first.invoice.invoiceNumber),
        first.invoice.invoiceNumber,
      );
      check(
        "Ödenecek = 1560 − 100 tevkifat",
        first.totals.payableTotal.toFixed(2) === "1460.00",
        first.totals.payableTotal.toFixed(2),
      );
      check("TL cariye kurla yansır (1460 × 35)", first.counterpartyAmount.toFixed(2) === "51100.00");
      const afterFirst = await tx.product.findFirstOrThrow({ where: { id: product.id, tenantId } });
      check("Stok 10 → 7, hizmet stok tutmaz", dec(afterFirst.stockQuantity).eq(7));
      const tryAfter = await tx.counterparty.findFirstOrThrow({ where: { id: tryCustomer.id, tenantId } });
      check("Cari bakiye +51100", dec(tryAfter.balance).eq(51100));

      // 2) Eksi stok engeli
      try {
        await postInvoice(tx, {
          tenantId,
          kind: "SALES",
          counterpartyId: usdCustomer.id,
          issueDate: new Date("2026-12-04"),
          currency: "USD",
          lines: [{ productId: product.id, quantity: 8, unitPrice: 100, vatRate: 20 }],
        });
        check("Eksi stok engellenir", false);
      } catch (err) {
        check("Eksi stok engellenir", err instanceof AccountingError, (err as Error).message);
      }

      // 3) Ardışık numara
      const second = await postInvoice(tx, {
        tenantId,
        kind: "SALES",
        counterpartyId: usdCustomer.id,
        issueDate: new Date("2026-12-04"),
        currency: "USD",
        lines: [{ productId: product.id, quantity: 2, unitPrice: "99.995", vatRate: 20 }],
      });
      const seqA = Number(first.invoice.invoiceNumber.slice(-9));
      const seqB = Number(second.invoice.invoiceNumber.slice(-9));
      check("Numara bir artar", seqB === seqA + 1, second.invoice.invoiceNumber);

      // 4) Kısmi tahsilat sonrası iptal engellenir
      await tx.invoice.update({
        where: { id: second.invoice.id, tenantId },
        data: applyPaymentToInvoice(second.invoice, "50"),
      });
      try {
        await cancelInvoice(tx, tenantId, second.invoice.id, "test");
        check("Tahsilatlı fatura iptal edilemez", false);
      } catch (err) {
        check("Tahsilatlı fatura iptal edilemez", err instanceof AccountingError);
      }

      // 5) İptal tüm etkileri geri alır
      await cancelInvoice(tx, tenantId, first.invoice.id, "Smoke iptal");
      const restored = await tx.product.findFirstOrThrow({ where: { id: product.id, tenantId } });
      const tryRestored = await tx.counterparty.findFirstOrThrow({ where: { id: tryCustomer.id, tenantId } });
      check(
        "İptalde stok geri gelir (7−2 satış +3 iade = 8)",
        dec(restored.stockQuantity).eq(8),
        String(restored.stockQuantity),
      );
      check("İptalde cari bakiye sıfırlanır", dec(tryRestored.balance).eq(0));

      // 6) Alış faturası: tedarikçi numarası zorunlu ve cari bazında benzersiz
      const supplier = await tx.counterparty.create({
        data: { tenantId, code: "SMK-SUP", name: "Smoke Tedarikçi", type: "SUPPLIER" },
      });
      await postInvoice(tx, {
        tenantId,
        kind: "PURCHASE",
        counterpartyId: supplier.id,
        issueDate: new Date("2026-12-04"),
        currency: "TRY",
        externalNumber: "ABC2026000000001",
        lines: [{ productId: product.id, quantity: 5, unitPrice: 60, vatRate: 20 }],
      });
      try {
        await postInvoice(tx, {
          tenantId,
          kind: "PURCHASE",
          counterpartyId: supplier.id,
          issueDate: new Date("2026-12-04"),
          currency: "TRY",
          externalNumber: "abc2026000000001",
          lines: [{ productId: product.id, quantity: 1, unitPrice: 60, vatRate: 20 }],
        });
        check("Aynı tedarikçi numarası tekrar girilemez", false);
      } catch (err) {
        check("Aynı tedarikçi numarası tekrar girilemez", err instanceof AccountingError);
      }
      const supplierAfter = await tx.counterparty.findFirstOrThrow({ where: { id: supplier.id, tenantId } });
      check("Alış faturası cariyi borçlandırır (−360)", dec(supplierAfter.balance).eq(-360));

      // 7) Hazine kuralları: kasa eksiye düşmez, döviz uyuşmazlığı engellenir, virman iki ucu da günceller
      const cash = await tx.cashRegister.create({
        data: { tenantId, name: "Smoke Kasa", currency: "TRY", openingBalance: 100, balance: 100 },
      });
      const usdBank = await tx.bankAccount.create({
        data: { tenantId, bankName: "Smoke USD Banka", currency: "USD", openingBalance: 0, balance: 0 },
      });
      const tryBank = await tx.bankAccount.create({
        data: { tenantId, bankName: "Smoke TL Banka", currency: "TRY", openingBalance: 0, balance: 0 },
      });
      const expectFail = async (label: string, fn: () => Promise<unknown>) => {
        try {
          await fn();
          check(label, false);
        } catch (err) {
          check(label, err instanceof AccountingError, (err as Error).message);
        }
      };
      await expectFail("Kasa eksiye düşmez", () =>
        adjustTreasury(tx, tenantId, { kind: "cash", id: cash.id }, dec(-150), "TRY"),
      );
      await expectFail("TL işlem USD hesaba yazılmaz", () =>
        adjustTreasury(tx, tenantId, { kind: "bank", id: usdBank.id }, dec(10), "TRY"),
      );
      await adjustTreasury(tx, tenantId, { kind: "cash", id: cash.id }, dec(-60), "TRY");
      await adjustTreasury(tx, tenantId, { kind: "bank", id: tryBank.id }, dec(60), "TRY");
      const cashAfter = await tx.cashRegister.findFirstOrThrow({ where: { id: cash.id, tenantId } });
      const bankAfter = await tx.bankAccount.findFirstOrThrow({ where: { id: tryBank.id, tenantId } });
      check("Virman: kasa 100→40, banka 0→60", dec(cashAfter.balance).eq(40) && dec(bankAfter.balance).eq(60));
      await expectFail("Banka eksiye düşebilir ama döviz yine kontrol edilir", () =>
        adjustTreasury(tx, tenantId, { kind: "bank", id: usdBank.id }, dec(-5), "EUR"),
      );

      // 8) Çek akışı: kayıt cariyi kapatır; tahsil bankaya girer; karşılıksız alacağı geri açar; verilen çek bankadan ödenir
      const customer = await tx.counterparty.create({
        data: { tenantId, code: "SMK-CQ", name: "Smoke Çek Müşteri", currency: "TRY", balance: 1000 },
      });
      const chq1 = await registerCheque(tx, {
        tenantId,
        direction: "PORTFOLIO",
        chequeNumber: "CQ-1",
        bankName: "Smoke Bank",
        dueDate: new Date("2027-01-10"),
        amount: 400,
        currency: "TRY",
        counterpartyId: customer.id,
      });
      const afterReceive = await tx.counterparty.findFirstOrThrow({ where: { id: customer.id, tenantId } });
      check("Alınan çek cari alacağı kapatır (1000→600)", dec(afterReceive.balance).eq(600));
      await transitionCheque(tx, tenantId, chq1.id, "COLLECT", { account: { kind: "bank", id: tryBank.id } });
      const bankAfterCollect = await tx.bankAccount.findFirstOrThrow({ where: { id: tryBank.id, tenantId } });
      check("Tahsil edilen çek bankaya girer (60→460)", dec(bankAfterCollect.balance).eq(460));
      await expectFail("Tahsil edilmiş çek tekrar işlenemez", () => transitionCheque(tx, tenantId, chq1.id, "BOUNCE"));
      const chq2 = await registerCheque(tx, {
        tenantId,
        direction: "PORTFOLIO",
        chequeNumber: "CQ-2",
        bankName: "Smoke Bank",
        dueDate: new Date("2027-01-10"),
        amount: 250,
        currency: "TRY",
        counterpartyId: customer.id,
      });
      await transitionCheque(tx, tenantId, chq2.id, "BOUNCE");
      const afterBounce = await tx.counterparty.findFirstOrThrow({ where: { id: customer.id, tenantId } });
      const reversed = await tx.financialTransaction.count({
        where: { tenantId, chequeId: chq2.id, isReversed: true },
      });
      check(
        "Karşılıksız çek alacağı geri açar ve kayıt hareketi ters sayılır",
        dec(afterBounce.balance).eq(600) && reversed === 1,
      );
      const chq3 = await registerCheque(tx, {
        tenantId,
        direction: "GIVEN",
        chequeNumber: "CQ-3",
        bankName: "Smoke Bank",
        dueDate: new Date("2027-01-10"),
        amount: 100,
        currency: "TRY",
        counterpartyId: supplier.id,
      });
      const supplierAfterCheque = await tx.counterparty.findFirstOrThrow({ where: { id: supplier.id, tenantId } });
      check("Verilen çek tedarikçi borcunu azaltır (−360→−260)", dec(supplierAfterCheque.balance).eq(-260));
      await expectFail("Verilen çek ciro edilemez", () =>
        transitionCheque(tx, tenantId, chq3.id, "ENDORSE", { endorseToCounterpartyId: customer.id }),
      );
      await transitionCheque(tx, tenantId, chq3.id, "PAY", { account: { kind: "bank", id: tryBank.id } });
      const bankAfterPay = await tx.bankAccount.findFirstOrThrow({ where: { id: tryBank.id, tenantId } });
      check("Verilen çek bankadan ödenir (460→360)", dec(bankAfterPay.balance).eq(360));

      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
    console.log("↺ Tüm test kayıtları geri alındı.");
  }
  await prisma.$disconnect();
}

void main();

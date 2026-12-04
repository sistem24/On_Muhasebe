import { type ChequeDirection, ChequeStatus, FinancialTxType, PaymentMethod } from "@/generated/prisma/client";
import type { ScopedTransactionClient } from "@/lib/prisma";

import { allowedChequeActions, type ChequeAction } from "./cheque-rules";
import { AccountingError } from "./invoice-posting";
import { money } from "./money";
import { adjustTreasury, type TreasuryAccount } from "./treasury";

/**
 * Çek/senet yaşam döngüsü.
 * - Müşteri çeki (PORTFOLIO): kayıtta carinin alacağı kapanır; sonra tahsil (kasa/banka), ciro (tedarikçiye)
 *   ya da karşılıksız (alacak yeniden açılır).
 * - Verilen çek (GIVEN): kayıtta tedarikçiye borç kapanır; sonra bankadan ödenir ya da karşılıksız çıkar (borç geri gelir).
 */
export { allowedChequeActions, CHEQUE_ACTION_LABEL, type ChequeAction } from "./cheque-rules";

interface RegisterChequeInput {
  tenantId: string;
  direction: ChequeDirection;
  chequeNumber: string;
  bankName: string;
  dueDate: Date;
  amount: number | string;
  currency: string;
  counterpartyId: string;
  notes?: string | null;
}

/** Çeki kaydeder ve cari etkisini (müşteri çekinde tahsilat, verilen çekte ödeme) aynı transaction'da işler. */
export async function registerCheque(tx: ScopedTransactionClient, input: RegisterChequeInput) {
  const amount = money(input.amount);
  if (amount.lte(0)) throw new AccountingError("Çek tutarı sıfırdan büyük olmalıdır.");

  const counterparty = await tx.counterparty.findFirst({
    where: { id: input.counterpartyId, tenantId: input.tenantId, isActive: true },
  });
  if (!counterparty) throw new AccountingError("Cari kart bulunamadı ya da pasif.");
  if (counterparty.currency !== input.currency) {
    throw new AccountingError(`Cari ${counterparty.currency} cinsinden; çek de aynı dövizde olmalı.`);
  }

  const cheque = await tx.cheque.create({
    data: {
      tenantId: input.tenantId,
      direction: input.direction,
      chequeNumber: input.chequeNumber.trim(),
      bankName: input.bankName.trim(),
      dueDate: input.dueDate,
      amount: amount.toFixed(2),
      currency: input.currency,
      status: ChequeStatus.IN_PORTFOLIO,
      counterpartyId: counterparty.id,
      notes: input.notes?.trim() || null,
    },
  });

  const isReceived = input.direction === "PORTFOLIO";
  // Alınan çek: müşterinin borcu (pozitif bakiye) azalır. Verilen çek: tedarikçiye borcumuz (negatif bakiye) azalır.
  await tx.counterparty.update({
    where: { id: counterparty.id, tenantId: input.tenantId },
    data: { balance: { increment: (isReceived ? amount.negated() : amount).toFixed(2) } },
  });
  await tx.financialTransaction.create({
    data: {
      tenantId: input.tenantId,
      type: isReceived ? FinancialTxType.COLLECTION : FinancialTxType.PAYMENT,
      method: PaymentMethod.CHEQUE,
      amount: amount.toFixed(2),
      currency: input.currency,
      counterpartyId: counterparty.id,
      chequeId: cheque.id,
      description: `${isReceived ? "Alınan" : "Verilen"} çek ${cheque.chequeNumber} (${cheque.bankName})`,
      transactionDate: new Date(),
    },
  });

  return cheque;
}

interface TransitionOptions {
  /** Tahsil (kasa/banka) ve ödeme (banka) için hesap */
  account?: TreasuryAccount;
  /** Ciro için hedef cari */
  endorseToCounterpartyId?: string;
}

export async function transitionCheque(
  tx: ScopedTransactionClient,
  tenantId: string,
  chequeId: string,
  action: ChequeAction,
  options: TransitionOptions = {},
) {
  const cheque = await tx.cheque.findFirst({ where: { id: chequeId, tenantId } });
  if (!cheque) throw new AccountingError("Çek kaydı bulunamadı.");
  if (!allowedChequeActions(cheque.direction, cheque.status).includes(action)) {
    throw new AccountingError(
      "Bu çek için seçilen işlem yapılamaz (çek portföyde değil ya da işlem türüne uygun değil).",
    );
  }

  const amount = money(cheque.amount);
  // tenantId her create çağrısında açıkça yazılır (statik kiracı taraması spread'i göremez).
  const base = {
    method: PaymentMethod.CHEQUE,
    amount: amount.toFixed(2),
    currency: cheque.currency,
    chequeId: cheque.id,
    transactionDate: new Date(),
  };

  switch (action) {
    case "COLLECT": {
      if (!options.account) throw new AccountingError("Tahsilatın gireceği kasa veya bankayı seçiniz.");
      const { name } = await adjustTreasury(tx, tenantId, options.account, amount, cheque.currency);
      await tx.financialTransaction.create({
        data: {
          ...base,
          tenantId,
          type: options.account.kind === "cash" ? FinancialTxType.CASH_IN : FinancialTxType.BANK_IN,
          cashRegisterId: options.account.kind === "cash" ? options.account.id : null,
          bankAccountId: options.account.kind === "bank" ? options.account.id : null,
          description: `Çek tahsili ${cheque.chequeNumber} → ${name}`,
        },
      });
      return tx.cheque.update({
        where: { id: cheque.id, tenantId },
        data: { status: ChequeStatus.COLLECTED, settledAt: new Date() },
      });
    }
    case "PAY": {
      if (options.account?.kind !== "bank") throw new AccountingError("Çekin ödendiği banka hesabını seçiniz.");
      const { name } = await adjustTreasury(tx, tenantId, options.account, amount.negated(), cheque.currency);
      await tx.financialTransaction.create({
        data: {
          ...base,
          tenantId,
          type: FinancialTxType.BANK_OUT,
          bankAccountId: options.account.id,
          description: `Verilen çek ödemesi ${cheque.chequeNumber} ← ${name}`,
        },
      });
      return tx.cheque.update({
        where: { id: cheque.id, tenantId },
        data: { status: ChequeStatus.PAID, settledAt: new Date() },
      });
    }
    case "ENDORSE": {
      const targetId = options.endorseToCounterpartyId;
      if (!targetId) throw new AccountingError("Çekin ciro edileceği cariyi seçiniz.");
      if (targetId === cheque.counterpartyId) throw new AccountingError("Çek, alındığı cariye ciro edilemez.");
      const target = await tx.counterparty.findFirst({ where: { id: targetId, tenantId, isActive: true } });
      if (!target) throw new AccountingError("Ciro edilecek cari bulunamadı ya da pasif.");
      if (target.currency !== cheque.currency) {
        throw new AccountingError(`Ciro edilecek cari ${target.currency} cinsinden; çek ${cheque.currency}.`);
      }
      // Tedarikçiye ödeme yerine geçer: ona olan borcumuz (negatif bakiye) azalır.
      await tx.counterparty.update({
        where: { id: target.id, tenantId },
        data: { balance: { increment: amount.toFixed(2) } },
      });
      await tx.financialTransaction.create({
        data: {
          ...base,
          tenantId,
          type: FinancialTxType.PAYMENT,
          counterpartyId: target.id,
          description: `Ciro edilen çek ${cheque.chequeNumber} (${cheque.bankName})`,
        },
      });
      return tx.cheque.update({
        where: { id: cheque.id, tenantId },
        data: { status: ChequeStatus.ENDORSED, endorsedCounterpartyId: target.id, settledAt: new Date() },
      });
    }
    case "BOUNCE": {
      // Kayıttaki cari etkisi geri alınır; kayıt hareketi ters kaydedilmiş sayılır (ekstreden düşer).
      if (cheque.counterpartyId) {
        const isReceived = cheque.direction === "PORTFOLIO";
        await tx.counterparty.update({
          where: { id: cheque.counterpartyId, tenantId },
          data: { balance: { increment: (isReceived ? amount : amount.negated()).toFixed(2) } },
        });
      }
      await tx.financialTransaction.updateMany({
        where: { tenantId, chequeId: cheque.id, type: { in: [FinancialTxType.COLLECTION, FinancialTxType.PAYMENT] } },
        data: { isReversed: true },
      });
      return tx.cheque.update({
        where: { id: cheque.id, tenantId },
        data: { status: ChequeStatus.BOUNCED, settledAt: new Date() },
      });
    }
  }
}

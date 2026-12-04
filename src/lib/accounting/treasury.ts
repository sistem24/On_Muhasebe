import type { ScopedTransactionClient } from "@/lib/prisma";

import { AccountingError } from "./invoice-posting";
import { type DecimalValue, dec, money } from "./money";

export type TreasuryAccount = { kind: "cash"; id: string } | { kind: "bank"; id: string };

/**
 * Kasa/banka bakiyesini değiştirir. Kurallar:
 * - Hesap firmaya ait ve aktif olmalı.
 * - Hesabın dövizi işlemin dövizine eşit olmalı (kur olmadan dövizler arası para taşınmaz).
 * - Kasa (fiziksel nakit) eksiye düşemez; banka hesabı düşebilir (KMH/kredi kartı).
 */
export async function adjustTreasury(
  tx: ScopedTransactionClient,
  tenantId: string,
  account: TreasuryAccount,
  delta: DecimalValue,
  currency: string,
): Promise<{ name: string }> {
  if (account.kind === "cash") {
    const cash = await tx.cashRegister.findFirst({ where: { id: account.id, tenantId, isActive: true } });
    if (!cash) throw new AccountingError("Kasa bulunamadı ya da pasif.");
    if (cash.currency !== currency)
      throw new AccountingError(`${cash.name} kasası ${cash.currency} cinsinden; işlem ${currency}.`);
    const next = money(cash.balance).plus(delta);
    if (next.lt(0)) {
      throw new AccountingError(
        `${cash.name} kasasında yeterli nakit yok (bakiye ${money(cash.balance).toFixed(2)} ${cash.currency}).`,
      );
    }
    await tx.cashRegister.update({
      where: { id: cash.id, tenantId },
      data: { balance: { increment: money(delta).toFixed(2) } },
    });
    return { name: cash.name };
  }

  const bank = await tx.bankAccount.findFirst({ where: { id: account.id, tenantId, isActive: true } });
  if (!bank) throw new AccountingError("Banka hesabı bulunamadı ya da pasif.");
  if (bank.currency !== currency) {
    throw new AccountingError(`${bank.bankName} hesabı ${bank.currency} cinsinden; işlem ${currency}.`);
  }
  await tx.bankAccount.update({
    where: { id: bank.id, tenantId },
    data: { balance: { increment: money(delta).toFixed(2) } },
  });
  return { name: bank.bankName };
}

/** Formdan gelen kasa/banka seçimini tek bir hesaba indirger; ikisi birden ya da hiçbiri seçiliyse hata. */
export function pickAccount(
  cashId: string | null | undefined,
  bankId: string | null | undefined,
  role: string,
): TreasuryAccount {
  if (cashId && bankId) throw new AccountingError(`${role} için kasa ya da bankadan yalnızca birini seçiniz.`);
  if (cashId) return { kind: "cash", id: cashId };
  if (bankId) return { kind: "bank", id: bankId };
  throw new AccountingError(`${role} kasa veya banka seçiniz.`);
}

export function sameAccount(a: TreasuryAccount, b: TreasuryAccount): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export { dec };

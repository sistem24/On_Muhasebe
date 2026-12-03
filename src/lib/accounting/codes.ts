import type { ScopedTransactionClient } from "@/lib/prisma";

const COUNTERPARTY_PREFIX = { CUSTOMER: "C", SUPPLIER: "S", BOTH: "K" } as const;

/**
 * Sıradaki cari kodu: müşteri C-0001, tedarikçi S-0001, karma K-0001. Mevcut en büyük numaranın bir fazlası;
 * benzersizlik ayrıca veritabanı kısıtıyla (tenantId, code) korunur.
 */
export async function nextCounterpartyCode(
  tx: ScopedTransactionClient,
  tenantId: string,
  type: keyof typeof COUNTERPARTY_PREFIX,
): Promise<string> {
  const prefix = `${COUNTERPARTY_PREFIX[type]}-`;
  const rows = await tx.counterparty.findMany({
    where: { tenantId, code: { startsWith: prefix } },
    select: { code: true },
  });
  const max = rows.reduce((acc, r) => {
    const n = Number.parseInt(r.code.slice(prefix.length), 10);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

/** Prisma benzersizlik ihlali (P2002) mi? */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === "P2002";
}

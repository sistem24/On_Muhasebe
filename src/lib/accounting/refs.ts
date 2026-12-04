import { prisma } from "@/lib/prisma";

import { AccountingError } from "./invoice-posting";

/**
 * İstemciden gelen yabancı anahtarların (cari, ürün) bu firmaya ait ve aktif olduğunu doğrular.
 * Prisma ilişkileri firma sınırını kendiliğinden korumaz: başka firmanın kimliği yazılırsa kayıt bağlanır.
 */
export async function assertTenantRefs(
  tenantId: string,
  refs: { counterpartyId?: string; productIds?: string[] },
): Promise<void> {
  if (refs.counterpartyId) {
    const found = await prisma.counterparty.count({
      where: { id: refs.counterpartyId, tenantId, isActive: true },
    });
    if (found === 0) throw new AccountingError("Cari kart bulunamadı ya da pasif.");
  }

  const productIds = [...new Set(refs.productIds ?? [])];
  if (productIds.length > 0) {
    const found = await prisma.product.count({ where: { id: { in: productIds }, tenantId, isActive: true } });
    if (found !== productIds.length)
      throw new AccountingError("Seçili stok/hizmet kartlarından biri bulunamadı ya da pasif.");
  }
}

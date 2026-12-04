/**
 * Çek yaşam döngüsünün saf kuralları (istemci ve sunucu ortak; Prisma'ya bağımlı değil).
 * - Müşteri çeki (PORTFOLIO): portföydeyken tahsil, ciro ya da karşılıksız.
 * - Verilen çek (GIVEN): portföydeyken bankadan ödenir ya da karşılıksız çıkar.
 * Diğer durumlar (tahsil edildi, ciro edildi, ödendi, karşılıksız) sondur; işlem yapılamaz.
 */
export type ChequeAction = "COLLECT" | "ENDORSE" | "BOUNCE" | "PAY";
export type ChequeDirectionValue = "PORTFOLIO" | "GIVEN";
export type ChequeStatusValue = "IN_PORTFOLIO" | "ENDORSED" | "COLLECTED" | "BOUNCED" | "PAID";

export const CHEQUE_ACTION_LABEL: Record<ChequeAction, string> = {
  COLLECT: "Tahsil Et",
  ENDORSE: "Ciro Et",
  BOUNCE: "Karşılıksız",
  PAY: "Ödendi",
};

export function allowedChequeActions(direction: ChequeDirectionValue, status: ChequeStatusValue): ChequeAction[] {
  if (status !== "IN_PORTFOLIO") return [];
  return direction === "PORTFOLIO" ? ["COLLECT", "ENDORSE", "BOUNCE"] : ["PAY", "BOUNCE"];
}

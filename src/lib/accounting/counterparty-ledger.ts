import { type DecimalValue, dec, money, type Numeric } from "./money";

/**
 * Cari defteri (ekstre) ve vade yaşlandırma. Tutarlar her zaman CARİNİN dövizindedir:
 * faturalar `counterpartyAmount` (tevkifat düşülmüş, kurla çevrilmiş), tahsilat/ödemeler işlem tutarıdır.
 * Borç (+) cariyi borçlandırır (bizden alacaklı olduğumuz tutar), alacak (−) azaltır.
 */
export interface LedgerEntryInput {
  id: string;
  date: Date;
  /** Aynı gün içinde sıra: önce belge (fatura), sonra hareket. */
  order: number;
  documentNo: string;
  description: string;
  debit: Numeric;
  credit: Numeric;
}

export interface LedgerRow {
  id: string;
  date: Date;
  documentNo: string;
  description: string;
  debit: DecimalValue;
  credit: DecimalValue;
  balance: DecimalValue;
}

export function buildStatement(entries: LedgerEntryInput[], openingBalance: Numeric = 0): LedgerRow[] {
  const sorted = [...entries].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.order - b.order || a.id.localeCompare(b.id),
  );
  let balance = money(openingBalance);
  return sorted.map((e) => {
    const debit = money(e.debit);
    const credit = money(e.credit);
    balance = balance.plus(debit).minus(credit);
    return {
      id: e.id,
      date: e.date,
      documentNo: e.documentNo,
      description: e.description,
      debit,
      credit,
      balance,
    };
  });
}

export interface OpenItem {
  /** Vade; yoksa düzenleme tarihi esas alınır. */
  dueDate: Date | null;
  issueDate: Date;
  /** Kalan tutar (carinin dövizinde, pozitif) */
  remaining: Numeric;
}

export interface AgingBuckets {
  notDue: DecimalValue;
  days1to30: DecimalValue;
  days31to60: DecimalValue;
  days61to90: DecimalValue;
  over90: DecimalValue;
  total: DecimalValue;
  overdue: DecimalValue;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Açık kalemleri vadesine göre yaşlandırır (vadesi gelmemiş / 1–30 / 31–60 / 61–90 / 90+ gün gecikmiş). */
export function ageOpenItems(items: OpenItem[], asOf: Date = new Date()): AgingBuckets {
  const buckets = {
    notDue: dec(0),
    days1to30: dec(0),
    days31to60: dec(0),
    days61to90: dec(0),
    over90: dec(0),
  };
  const today = startOfDay(asOf);
  for (const item of items) {
    const amount = money(item.remaining);
    if (amount.lte(0)) continue;
    const due = startOfDay(item.dueDate ?? item.issueDate);
    const daysLate = Math.floor((today - due) / DAY_MS);
    if (daysLate <= 0) buckets.notDue = buckets.notDue.plus(amount);
    else if (daysLate <= 30) buckets.days1to30 = buckets.days1to30.plus(amount);
    else if (daysLate <= 60) buckets.days31to60 = buckets.days31to60.plus(amount);
    else if (daysLate <= 90) buckets.days61to90 = buckets.days61to90.plus(amount);
    else buckets.over90 = buckets.over90.plus(amount);
  }
  const overdue = buckets.days1to30.plus(buckets.days31to60).plus(buckets.days61to90).plus(buckets.over90);
  return { ...buckets, overdue, total: overdue.plus(buckets.notDue) };
}

/**
 * Faturanın cari dövizindeki kalan tutarı: cariye yansıyan tutar × (kalan / ödenecek).
 * Tahsilatlar fatura dövizinde tutulduğu için oranla çevrilir.
 */
export function remainingInCounterpartyCurrency(invoice: {
  counterpartyAmount: Numeric;
  payableTotal: Numeric;
  paidAmount: Numeric;
}): DecimalValue {
  const payable = dec(invoice.payableTotal);
  if (payable.lte(0)) return dec(0);
  const remainingRatio = payable.minus(dec(invoice.paidAmount)).dividedBy(payable);
  const value = money(dec(invoice.counterpartyAmount).times(remainingRatio));
  return value.lt(0) ? dec(0) : value;
}

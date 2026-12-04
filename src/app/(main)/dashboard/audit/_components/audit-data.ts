import { z } from "zod";

export const AUDIT_PAGE_SIZE = 50;

/** Kayıtlardaki modül anahtarlarının Türkçe adları (bilinmeyen anahtar olduğu gibi gösterilir). */
export const AUDIT_MODULE_LABELS: Record<string, string> = {
  auth: "Oturum & Güvenlik",
  finance: "Kasa, Banka & Çek",
  invoice: "Fatura",
  crm: "Cari Hesaplar",
  counterparty: "Cari Hesaplar",
  products: "Stok & Hizmet",
  product: "Stok & Hizmet",
  quotes: "Teklif",
  orders: "Sipariş",
  waybills: "İrsaliye",
  "e-documents": "e-Belge",
  production: "Üretim",
  hr: "Personel & Bordro",
  calendar: "Çalışma Takvimi",
  assets: "Şirket Varlıkları",
  asset: "Şirket Varlıkları",
  users: "Kullanıcılar",
  roles: "Roller & Yetkiler",
  settings: "Firma Ayarları",
  tenant: "Firma",
  currency: "Döviz Kurları",
  import: "İçe Aktarma",
  backup: "Yedekleme",
  email: "E-posta",
  report: "Raporlar",
  dashboard: "Kontrol Paneli",
};

export function moduleLabel(key: string): string {
  return AUDIT_MODULE_LABELS[key] ?? key;
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);

/** URL filtreleri; geçersiz değerler sessizce yok sayılır. */
export const auditFilterSchema = z.object({
  modul: z.string().max(40).optional().catch(undefined),
  kullanici: z.string().max(64).optional().catch(undefined),
  islem: z.enum(["CREATE", "UPDATE", "DELETE"]).optional().catch(undefined),
  baslangic: isoDate,
  bitis: isoDate,
  sayfa: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export type AuditFilters = z.infer<typeof auditFilterSchema>;

/** Türkiye saati (UTC+3, yaz saati uygulaması yok) gün sınırları; sunucu UTC'de çalışsa da doğru gün süzülür. */
export function turkeyDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+03:00`);
}

export function turkeyDayEnd(date: string): Date {
  return new Date(`${date}T23:59:59.999+03:00`);
}

/** Filtreleri koruyarak sayfa bağlantısı üretir. */
export function auditHref(filters: AuditFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.modul) params.set("modul", filters.modul);
  if (filters.kullanici) params.set("kullanici", filters.kullanici);
  if (filters.islem) params.set("islem", filters.islem);
  if (filters.baslangic) params.set("baslangic", filters.baslangic);
  if (filters.bitis) params.set("bitis", filters.bitis);
  if (page > 1) params.set("sayfa", String(page));
  const query = params.toString();
  return query ? `/dashboard/audit?${query}` : "/dashboard/audit";
}

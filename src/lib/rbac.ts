export const MODULE_CATALOG = [
  {
    id: "default",
    label: "Kontrol Paneli",
    description: "Özet kartlar, grafikler ve kritik stok uyarıları",
    lockable: false,
  },
  {
    id: "finance",
    label: "Patron Paneli & Finans",
    description: "Üst yönetim göstergeleri, kasa, banka, çek ve giderler",
    lockable: true,
  },
  {
    id: "crm",
    label: "Cari Hesaplar",
    description: "Müşteri, tedarikçi kartları, ekstre ve mutabakat",
    lockable: true,
  },
  {
    id: "products",
    label: "Stok & Hizmet",
    description: "Ürün/hizmet kartları, fiyat geçmişi ve sayım",
    lockable: true,
  },
  {
    id: "invoice",
    label: "Fatura & e-İşlemler",
    description: "Alış/satış faturaları, taslak kurtarma ve GİB e-işlemler",
    lockable: true,
  },
  {
    id: "logistics",
    label: "Teklif, Sipariş & Sevkiyat",
    description: "Teklif, sipariş, irsaliye ve kısmi faturalandırma",
    lockable: true,
  },
  {
    id: "production",
    label: "Üretim Yönetimi (MRP)",
    description: "Üretim reçeteleri (BOM), fire ve malzeme ihtiyaç analizi",
    lockable: true,
  },
  {
    id: "hr",
    label: "Personel & Bordro",
    description: "Personel kartları, maaş/avans, yoklama, puantaj ve izin",
    lockable: true,
  },
  { id: "calendar", label: "Çalışma Takvimi", description: "Mesai saatleri ve resmi tatil günleri", lockable: true },
  {
    id: "assets",
    label: "Şirket Varlıkları (Filo & Zimmet)",
    description: "Araç bakım/sigorta uyarıları ve demirbaş zimmetleme",
    lockable: true,
  },
  {
    id: "executive",
    label: "Patron Paneli (Firmanın Nabzı)",
    description: "Üst yönetim finansal göstergeleri ve canlı sunum modu",
    lockable: true,
  },
  {
    id: "analytics",
    label: "Raporlar & Analiz",
    description: "12 aylık kârlılık, stok dengesi ve yönetici raporları",
    lockable: true,
  },
  {
    id: "settings",
    label: "Sistem & Yetki Yönetimi",
    description: "Kullanıcılar, roller, menü yönetimi ve işlem geçmişi",
    lockable: false,
  },
] as const;

export const PERMISSION_CATALOG = [
  { code: "dashboard:read", module: "dashboard", description: "Kontrol ve patron panellerini görüntüleme" },
  { code: "counterparty:manage", module: "counterparty", description: "Cari hesap ve mutabakat yönetimi" },
  { code: "product:manage", module: "product", description: "Stok, hizmet ve fiyat geçmişi yönetimi" },
  { code: "invoice:manage", module: "invoice", description: "Fatura, teklif, sipariş ve irsaliye yönetimi" },
  { code: "finance:manage", module: "finance", description: "Kasa, banka, çek ve gider yönetimi" },
  { code: "production:manage", module: "production", description: "Üretim reçetesi ve MRP yönetimi" },
  { code: "hr:manage", module: "hr", description: "Personel, puantaj, izin ve bordro yönetimi" },
  { code: "asset:manage", module: "asset", description: "Araç filo ve demirbaş zimmet yönetimi" },
  { code: "report:read", module: "report", description: "Finansal raporlar ve AI işletme analizi" },
  { code: "settings:manage", module: "settings", description: "Firma, rol, yetki ve tema ayarları" },
] as const;

export type PermissionCode = (typeof PERMISSION_CATALOG)[number]["code"];

export function hasPermission(permissions: readonly string[], code: PermissionCode): boolean {
  return permissions.includes(code);
}

/** Menü öğesi (sidebar-items id) → görüntülemek için gereken izin. Sayfalardaki requireTenantContext ile aynıdır. */
const NAV_ITEM_PERMISSION: Record<string, PermissionCode> = {
  default: "dashboard:read",
  executive: "dashboard:read",
  finance: "finance:manage",
  analytics: "report:read",
  crm: "counterparty:manage",
  products: "product:manage",
  invoice: "invoice:manage",
  "invoice-list": "invoice:manage",
  "e-documents": "invoice:manage",
  logistics: "invoice:manage",
  production: "production:manage",
  hr: "hr:manage",
  calendar: "hr:manage",
  assets: "asset:manage",
  "settings-menu": "settings:manage",
  users: "settings:manage",
  roles: "settings:manage",
  audit: "settings:manage",
};

/** Kullanıcının izni olmadığı menü öğeleri: firma düzeyindeki gizli modüllerle birleştirilerek menüden çıkarılır. */
export function navItemsWithoutPermission(permissions: readonly string[]): string[] {
  return Object.entries(NAV_ITEM_PERMISSION)
    .filter(([, code]) => !hasPermission(permissions, code))
    .map(([id]) => id);
}

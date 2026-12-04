import {
  Banknote,
  Calendar,
  Car,
  ChartBar,
  ContactRound,
  Factory,
  FileCheck2,
  Forklift,
  Gauge,
  History,
  LayoutDashboard,
  Lock,
  type LucideIcon,
  Package,
  Presentation,
  ReceiptText,
  Settings,
  SlidersHorizontal,
  UserRound,
  Users,
} from "lucide-react";

export type NavBadge = "new" | "updated" | "soon";

export interface NavSubItem {
  id: string;
  title: string;
  description?: string;
  url: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

interface NavItemBase {
  id: string;
  title: string;
  icon?: LucideIcon;
  badge?: NavBadge;
  disabled?: boolean;
  newTab?: boolean;
}

export interface NavMainLinkItem extends NavItemBase {
  url: string;
  subItems?: never;
}

export interface NavMainParentItem extends NavItemBase {
  subItems: NavSubItem[];
}

export type NavMainItem = NavMainLinkItem | NavMainParentItem;

export interface NavGroup {
  id: number;
  label?: string;
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Genel",
    items: [
      {
        id: "default",
        title: "Kontrol Paneli",
        url: "/dashboard/default",
        icon: LayoutDashboard,
      },
      {
        id: "executive",
        title: "Patron Paneli (Nabız)",
        url: "/dashboard/executive",
        icon: Presentation,
      },
      {
        id: "finance",
        title: "Kasa, Banka & Giderler",
        url: "/dashboard/finance",
        icon: Banknote,
      },
      {
        id: "analytics",
        title: "Raporlar & Analiz",
        url: "/dashboard/analytics",
        icon: Gauge,
      },
    ],
  },
  {
    id: 2,
    label: "Operasyon",
    items: [
      {
        id: "crm",
        title: "Cari Hesaplar",
        url: "/dashboard/crm",
        icon: ChartBar,
      },
      {
        id: "products",
        title: "Stok & Hizmet",
        url: "/dashboard/products",
        icon: Package,
      },
      {
        id: "invoice",
        title: "Fatura & e-İşlemler",
        icon: ReceiptText,
        subItems: [
          {
            id: "invoice-list",
            title: "Faturalar & Taslaklar",
            description: "Alış/satış faturaları ve auto-draft kurtarma",
            url: "/dashboard/invoice",
            icon: ReceiptText,
          },
          {
            id: "e-documents",
            title: "e-İşlemler (GİB)",
            description: "e-Fatura, e-Arşiv, e-İrsaliye ve gelen kutusu",
            url: "/dashboard/e-documents",
            icon: FileCheck2,
          },
        ],
      },
      {
        id: "logistics",
        title: "Teklif & Sevkiyat",
        url: "/dashboard/logistics",
        icon: Forklift,
      },
      {
        id: "production",
        title: "Üretim (MRP)",
        url: "/dashboard/production",
        icon: Factory,
      },
      {
        id: "hr",
        title: "Personel & Bordro",
        url: "/dashboard/hr",
        icon: ContactRound,
      },
      {
        id: "calendar",
        title: "Çalışma Takvimi",
        url: "/dashboard/calendar",
        icon: Calendar,
      },
      {
        id: "assets",
        title: "Şirket Varlıkları",
        url: "/dashboard/assets",
        icon: Car,
      },
    ],
  },
  {
    id: 3,
    label: "Sistem Yönetimi",
    items: [
      {
        id: "settings",
        title: "Sistem & Yetkiler",
        icon: Settings,
        subItems: [
          {
            id: "settings-menu",
            title: "Firma & Menü Yönetimi",
            description: "Modül gizleme, firma bilgileri ve audit log",
            url: "/dashboard/settings",
            icon: SlidersHorizontal,
          },
          {
            id: "users",
            title: "Kullanıcılar",
            description: "Ekip üyeleri ve rol atamaları",
            url: "/dashboard/users",
            icon: Users,
          },
          {
            id: "roles",
            title: "Roller & Yetkiler",
            description: "RBAC modül erişim izinleri",
            url: "/dashboard/roles",
            icon: Lock,
          },
          {
            id: "audit",
            title: "Denetim Kaydı",
            description: "Kullanıcı işlemleri ve güvenlik olayları",
            url: "/dashboard/audit",
            icon: History,
          },
          {
            id: "profile",
            title: "Profilim",
            description: "Aktif kullanıcı hesap bilgileri",
            url: "/dashboard/profile",
            icon: UserRound,
          },
        ],
      },
    ],
  },
];

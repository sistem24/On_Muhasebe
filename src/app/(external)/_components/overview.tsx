import Link from "next/link";

const includedScreens = [
  { name: "Kontrol Paneli", href: "/dashboard/default" },
  { name: "Patron Paneli & Finans", href: "/dashboard/finance" },
  { name: "Cari Hesaplar", href: "/dashboard/crm" },
  { name: "Stok & Hizmet", href: "/dashboard/products" },
  { name: "Fatura & e-İşlemler", href: "/dashboard/invoice" },
  { name: "Sipariş & Sevkiyat", href: "/dashboard/logistics" },
  { name: "Personel & Bordro", href: "/dashboard/hr" },
  { name: "Çalışma Takvimi", href: "/dashboard/calendar" },
  { name: "Raporlar & Analiz", href: "/dashboard/analytics" },
];

export function Overview() {
  return (
    <section aria-labelledby="overview-title">
      <div className="grid grid-cols-1 gap-12 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] md:gap-16">
        <div className="flex flex-col gap-10 md:gap-12">
          <div className="flex flex-col gap-4">
            <p className="text-muted-foreground text-caption font-medium">Platform Hakkında</p>
            <h2 className="text-section-title text-pretty" id="overview-title">
              Çoklu kiracılı (Multi-Tenant) mimariye sahip modern KOBİ ön muhasebe ve operasyon platformu.
            </h2>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-muted-foreground text-caption font-medium">Tutarlı Tasarım & Modüler Yapı</p>
            <p className="text-muted-foreground text-body leading-6">
              Cari, stok, fatura, üretim (MRP), personel puantaj ve varlık yönetimi ekranları; ortak tema, yazı boyutu
              ve tablo yoğunluğu kurallarıyla tek tasarım sisteminden beslenir.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="text-overline text-muted-foreground uppercase">Aktif Modüller</h3>
          <ul className="text-body grid grid-cols-1 gap-2 sm:grid-cols-2">
            {includedScreens.map((screen) => (
              <li key={screen.name}>
                <Link
                  className="decoration-border hover:decoration-foreground underline underline-offset-4 transition-colors"
                  href={screen.href}
                >
                  {screen.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

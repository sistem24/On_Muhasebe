import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Briefcase,
  Calculator,
  Factory,
  HardHat,
  KeyRound,
  Lock,
  Package,
  ScrollText,
  Server,
  ShieldCheck,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

/**
 * Landing içeriğinin tek kaynağı.
 *
 * Aynı metinler hem arayüzde hem yapılandırılmış veride (FAQPage, ItemList, featureList)
 * kullanılır; iki yerde ayrı cümle yazmak yerine buradan besleyin.
 */
export interface LandingFeature {
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface LandingModule {
  name: string;
  description: string;
}

export interface LandingStep {
  title: string;
  description: string;
}

export interface LandingAudience {
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface LandingFaq {
  question: string;
  answer: string;
}

export const FEATURES: readonly LandingFeature[] = [
  {
    title: "Kuruş hassasiyetli finans",
    description:
      "Para alanları Decimal olarak saklanır; iskonto, KDV ve tevkifat satır bazında yuvarlanır, toplamlar sunucuda hesaplanır.",
    icon: Calculator,
  },
  {
    title: "Cari hesap ve yaşlandırma",
    description:
      "Tarih sıralı ekstre, yürüyen bakiye, vade yaşlandırma ve mutabakat. Tahsilatlar cari kaydın para biriminde izlenir.",
    icon: Users,
  },
  {
    title: "Stok hareketleri ve fatura",
    description:
      "Satış ve alış faturası stok hareketi oluşturur; eksi stok kontrolü, seri numarası ve fatura iptali kuralları uygulanır.",
    icon: Package,
  },
  {
    title: "Kasa, banka ve çek",
    description:
      "Virman, gider ödemesi ve çek portföyü tek hazine kuralıyla işler. Kasa bakiyesi eksiye düşmez, döviz uyumu korunur.",
    icon: Wallet,
  },
  {
    title: "Gerçek kayıtlardan raporlar",
    description:
      "Net satış ve alış, KDV özeti, dönem karşılaştırması, kritik stok uyarıları ve patron paneli aynı veriden üretilir.",
    icon: BarChart3,
  },
  {
    title: "Rol bazlı erişim ve denetim",
    description:
      "Her sorgu firma kapsamında doğrulanır; rol izinleri menüyü süzer, kritik işlemler denetim kaydına yazılır.",
    icon: ShieldCheck,
  },
];

export const AVAILABLE_MODULES: readonly LandingModule[] = [
  {
    name: "Finans, kasa ve banka",
    description: "Kasa, banka, virman, gider ödemesi ve çek portföyü.",
  },
  {
    name: "Cari hesaplar",
    description: "Cari kart, ekstre, yaşlandırma ve mutabakat.",
  },
  {
    name: "Stok ve hizmet",
    description: "Kart, fiyat geçmişi, kritik stok ve stok hareketleri.",
  },
  {
    name: "Fatura",
    description: "Satış ve alış, iskonto, KDV, tevkifat, döviz kuru ve iptal.",
  },
  {
    name: "Giderler",
    description: "Kategori bazlı gider kaydı ve hazine bakiyesine yansıma.",
  },
  {
    name: "Raporlar",
    description: "Net satış, KDV özeti, dönem karşılaştırması ve patron paneli.",
  },
  {
    name: "Kullanıcılar ve roller",
    description: "Davet, rol izinleri, pasifleştirme ve oturum yönetimi.",
  },
  {
    name: "Denetim kaydı",
    description: "Oturum, şifre ve kritik işlemlerin filtrelenebilir geçmişi.",
  },
];

export const ROADMAP_MODULES: readonly LandingModule[] = [
  {
    name: "e-Fatura, e-Arşiv ve e-İrsaliye",
    description: "Özel entegratör adaptörü; sözleşme sonrası canlı kullanıma alınır.",
  },
  {
    name: "Personel, puantaj ve izin",
    description: "Personel kartı, puantaj, izin ve bordro hazırlığı.",
  },
  {
    name: "Üretim (MRP)",
    description: "Reçete, bileşen ve üretim emri akışı.",
  },
  {
    name: "Varlık ve araç yönetimi",
    description: "Demirbaş, araç, bakım ve zimmet takibi.",
  },
];

export const STEPS: readonly LandingStep[] = [
  {
    title: "Hesap oluşturun",
    description: "E-posta ile kaydolun; üretim ortamında e-posta doğrulaması istenir.",
  },
  {
    title: "Firmanızı tanımlayın",
    description:
      "Unvan, vergi dairesi, VKN/TCKN ve para birimini girin. Firma Yöneticisi, Muhasebe Personeli ve Görüntüleyici rolleri hazır gelir.",
  },
  {
    title: "Kayıtlarınıza başlayın",
    description:
      "Cari, stok ve kasa kartlarını açın; fatura, tahsilat ve giderleri işleyin. Panel ve raporlar aynı veriden beslenir.",
  },
];

export const SECURITY_POINTS: readonly LandingFeature[] = [
  {
    title: "Firma bazında izolasyon",
    description: "Tenant kapsamı Prisma katmanında zorunlu tutulur; kapsam dışı sorgu çalışma zamanında hata verir.",
    icon: Server,
  },
  {
    title: "Rol bazlı yetkilendirme",
    description: "Sayfa ve sunucu eylemleri izin kontrolünden geçer; kullanıcı yalnızca yetkili olduğu menüyü görür.",
    icon: KeyRound,
  },
  {
    title: "Denetim kaydı",
    description: "Oturum, şifre değişikliği, davet ve kritik kayıt işlemleri kimin ne zaman yaptığıyla saklanır.",
    icon: ScrollText,
  },
  {
    title: "KVKK ve güvenlik başlıkları",
    description:
      "Aydınlatma metni ve kullanım koşulları onayı sürümüyle saklanır; CSP, HSTS ve nosniff başlıkları uygulanır.",
    icon: Lock,
  },
];

export const AUDIENCES: readonly LandingAudience[] = [
  {
    title: "Toptan ve perakende ticaret",
    description: "Cari bakiye, vade takibi, stok hareketi ve tahsilat akışı.",
    icon: Truck,
  },
  {
    title: "Üretim ve atölye",
    description: "Hammadde stok kontrolü, fatura ve maliyet takibi.",
    icon: Factory,
  },
  {
    title: "Hizmet işletmeleri",
    description: "Gider, kasa/banka ve müşteri alacağı yönetimi.",
    icon: Briefcase,
  },
  {
    title: "İnşaat ve taahhüt",
    description: "Proje giderleri, tedarikçi cari ve çek/senet portföyü.",
    icon: HardHat,
  },
];

export const FAQ_ITEMS: readonly LandingFaq[] = [
  {
    question: "Ön muhasebe programı ne işe yarar?",
    answer:
      "Cari, stok, fatura, kasa/banka ve gider kayıtlarını tek yerde tutar; mali müşavirinize aktarılacak veriyi düzenli hâle getirir. Resmî muhasebe, beyanname ve mali müşavirlik süreçlerinin yerini almaz.",
  },
  {
    question: "Verilerim başka firmalardan ayrılıyor mu?",
    answer:
      "Evet. Her kayıt firma kimliğiyle kapsamlandırılır ve bu filtre veritabanı erişim katmanında zorunludur. Bir firmanın kullanıcısı başka bir firmanın cari, fatura veya personel kaydına erişemez; yetkisiz denemeler reddedilir ve denetim kaydına yazılır.",
  },
  {
    question: "e-Fatura ve e-Arşiv desteği var mı?",
    answer:
      "e-Belge altyapısı ve entegratör adaptörü hazırdır. Canlı e-Fatura, e-Arşiv ve e-İrsaliye kullanımı özel entegratör sözleşmesi gerektirdiği için entegrasyon başlangıçta test modundadır.",
  },
  {
    question: "KDV tevkifatı ve dövizli fatura hesaplanıyor mu?",
    answer:
      "Evet. İskonto, KDV ve tevkifat satır bazında hesaplanır; dövizli faturada kur ve cari hesabın para birimi dikkate alınır. Toplamlar kuruş hassasiyetiyle sunucuda üretilir.",
  },
  {
    question: "Kullanmak için muhasebe bilgisi gerekir mi?",
    answer:
      "Temel cari, stok ve fatura kavramlarına aşinalık yeterlidir. Platform mali müşavirlik, vergi danışmanlığı veya hukuki danışmanlık hizmeti sunmaz.",
  },
  {
    question: "Verilerimi dışa aktarabilir miyim?",
    answer:
      "Liste ve raporları PDF veya Excel olarak indirebilirsiniz. Dışa aktarma uçları oturum ve izin kontrolünden geçer; dosya adları ve satır sayıları güvenli sınırlarla üretilir.",
  },
  {
    question: "Fiyatlandırma nasıl belirlenecek?",
    answer:
      "Planlar ve fiyatlar duyurulduğunda bu sayfada yayınlanacaktır. Bu süreçte hesap oluşturarak platformun modüllerini inceleyebilirsiniz.",
  },
  {
    question: "Hangi tarayıcılar destekleniyor?",
    answer:
      "Güncel Chrome, Edge, Firefox ve Safari sürümleri desteklenir. Yönetim paneli masaüstü ve tablette tam, telefonda temel işlemler için kullanılabilir.",
  },
];

/** Hero ve yapılandırılmış veride kullanılan kısa güven maddeleri. */
export const TRUST_POINTS: readonly string[] = [
  "Çok kiracılı mimari",
  "Kuruş hassasiyetli hesaplama",
  "Rol bazlı yetki",
  "Denetim kaydı",
];

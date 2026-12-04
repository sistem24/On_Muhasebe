import Link from "next/link";

import type { Metadata } from "next";

import { LEGAL_MODIFIED_TIME, LEGAL_ROUTES } from "@/config/legal";
import { SEO } from "@/config/seo";
import { createPageMetadata } from "@/lib/seo/metadata";

import { LegalDocument, type LegalSection } from "../_components/legal-document";
import { legalEntity } from "../_components/legal-entity";

export const metadata: Metadata = createPageMetadata({
  title: "Kullanım Koşulları",
  description:
    "Platformun kullanımına ilişkin taraflar, hizmetin niteliği, abonelik, veri sorumluluğu, fikri mülkiyet ve sorumluluk koşulları.",
  path: SEO.routes.terms,
  keywords: ["kullanım koşulları", "ön muhasebe yazılımı sözleşmesi", "SaaS kullanım koşulları"],
  type: "article",
  modifiedTime: LEGAL_MODIFIED_TIME,
});

export default function TermsPage() {
  const entity = legalEntity();

  const sections: LegalSection[] = [
    {
      heading: "Taraflar ve kapsam",
      body: (
        <p>
          Bu koşullar, {entity.name} tarafından {entity.site} adresinde sunulan çok kiracılı ön muhasebe platformunun
          (“Platform”) abone firmalar ve onların yetkilendirdiği kullanıcılar tarafından kullanımını düzenler. Hesap
          oluşturan ya da davetle hesabını etkinleştiren kişi bu koşulları kabul etmiş sayılır.
        </p>
      ),
    },
    {
      heading: "Hizmetin niteliği",
      body: (
        <>
          <p>
            Platform; cari, stok, fatura, kasa/banka/çek, gider, raporlama ve ilgili modüllerle ön muhasebe kayıtlarının
            tutulmasına yardımcı bir yazılım hizmetidir. Mali müşavirlik, vergi danışmanlığı ya da hukuki danışmanlık
            hizmeti değildir.
          </p>
          <p>
            Beyanname, resmî defter ve e-belge süreçlerinin mevzuata uygunluğunun kontrolü abone firmanın ve mali
            müşavirinin sorumluluğundadır. Yapay zekâ asistanının ürettiği yanıtlar bilgi amaçlıdır; karar vermeden önce
            doğrulanmalıdır.
          </p>
        </>
      ),
    },
    {
      heading: "Hesap ve güvenlik",
      body: (
        <ul>
          <li>Kullanıcı, giriş bilgilerini gizli tutmakla ve hesabında yapılan işlemlerden sorumludur.</li>
          <li>
            Firma yöneticisi kullanıcı davet eder, rollerini belirler ve hesapları pasifleştirebilir; yetkiler rol
            bazlıdır.
          </li>
          <li>Yetkisiz kullanım fark edildiğinde derhâl şifre değiştirilmeli ve diğer oturumlar kapatılmalıdır.</li>
        </ul>
      ),
    },
    {
      heading: "Veriler",
      body: (
        <>
          <p>
            Firmanın platforma girdiği iş verileri firmaya aittir ve yalnızca o firmanın yetkili kullanıcılarına
            gösterilir. Firma yöneticisi verilerinin tamamını Ayarlar → Yedekleme bölümünden dilediği an dışa
            aktarabilir.
          </p>
          <p>
            Kişisel verilerin işlenmesine ilişkin ayrıntılar{" "}
            <Link href={LEGAL_ROUTES.privacy} className="underline underline-offset-4">
              KVKK Aydınlatma Metni
            </Link>
            'nde yer alır.
          </p>
        </>
      ),
    },
    {
      heading: "Kabul edilemez kullanım",
      body: (
        <ul>
          <li>Platformun güvenlik önlemlerini aşmaya, başka firmaların verilerine erişmeye çalışmak,</li>
          <li>Hizmeti aşırı yükleyecek otomatik istekler göndermek,</li>
          <li>Mevzuata aykırı, yanıltıcı ya da üçüncü kişilerin haklarını ihlal eden kayıt tutmak.</li>
        </ul>
      ),
    },
    {
      heading: "Değişiklikler ve hizmetin sürekliliği",
      body: (
        <p>
          Platform geliştirildikçe özellikler değişebilir. Bu koşullarda esaslı bir değişiklik yapılırsa sürüm tarihi
          güncellenir ve kullanıcılar bilgilendirilir. Planlı bakımlar mümkün olduğunca önceden duyurulur.
        </p>
      ),
    },
    {
      heading: "Uygulanacak hukuk",
      body: <p>Bu koşullar Türkiye Cumhuriyeti hukukuna tabidir.</p>,
    },
  ];

  return (
    <LegalDocument
      title="Kullanım Koşulları"
      description="Platformu kullanırken geçerli olan kurallar ve sorumluluklar."
      path={SEO.routes.terms}
      sections={sections}
    />
  );
}

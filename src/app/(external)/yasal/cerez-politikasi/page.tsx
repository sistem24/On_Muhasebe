import type { Metadata } from "next";

import { LEGAL_MODIFIED_TIME, LEGAL_ROUTES } from "@/config/legal";
import { SEO } from "@/config/seo";
import { createPageMetadata } from "@/lib/seo/metadata";

import { LegalDocument, type LegalSection } from "../_components/legal-document";

export const metadata: Metadata = createPageMetadata({
  title: "Çerez Politikası",
  description: "OnMuhasebe platformunun hangi çerezleri kullandığı, amacı ve nasıl yönetileceği hakkında bilgi.",
  path: LEGAL_ROUTES.cookies,
  keywords: ["çerez politikası", "çerez kullanımı", "KVKK çerez", "zorunlu çerez"],
  type: "article",
  modifiedTime: LEGAL_MODIFIED_TIME,
});

export default function CookiePolicyPage() {
  const sections: LegalSection[] = [
    {
      heading: "Çerez nedir?",
      body: (
        <p>
          Çerezler, ziyaret ettiğiniz web sitesi tarafından tarayıcınıza kaydedilen küçük metin dosyalarıdır. Bu
          dosyalar oturumunuzu açık tutmak, tercihlerinizi hatırlamak ve hizmetin düzgün çalışmasını sağlamak gibi temel
          işlevler için kullanılır.
        </p>
      ),
    },
    {
      heading: "Kullandığımız çerezler",
      body: (
        <>
          <p>
            Platform yalnızca hizmetin çalışması için zorunlu olan çerezleri kullanır. Analitik, reklam veya profil
            oluşturma amacıyla herhangi bir çerez kullanılmaz ve üçüncü taraf izleme araçlarına yer verilmez.
          </p>
          <ul>
            <li>
              <strong>Oturum çerezi:</strong> Giriş yaptığınızda kimliğinizi doğrulayan ve oturum boyunca aktif kalan
              çerez. Tarayıcıyı kapattığınızda veya oturumu kapattığınızda silinir. Sunucu tarafında şifrelenmiş bir
              oturum kimliğini içerir; kişisel verileriniz çerezin içinde tutulmaz.
            </li>
            <li>
              <strong>Tema ve görünüm çerezi:</strong> Seçtiğiniz renk temasını ve yazı ölçeğini hatırlar. Yalnızca
              görünüm tercihini saklar; kimlik veya işlem verisi içermez.
            </li>
          </ul>
        </>
      ),
    },
    {
      heading: "Zorunlu çerezler ve onay",
      body: (
        <p>
          Oturum çerezi hizmetin çalışması için teknik olarak zorunludur; bu nedenle 6698 sayılı KVKK ve ilgili mevzuat
          kapsamında açık rıza gerekmez. Platformu kullanmaya devam etmeniz, zorunlu çerezlerin cihazınıza
          yerleştirilmesini kabul ettiğiniz anlamına gelir. Zorunlu çerezleri devre dışı bırakmak hizmetin çalışmasını
          engeller.
        </p>
      ),
    },
    {
      heading: "Çerezleri yönetme",
      body: (
        <>
          <p>
            Tarayıcınızın ayarları bölümünden çerezleri silebilir veya yeni çerez kabul edilmesini engelleyebilirsiniz.
            Oturum çerezini silerseniz oturumunuz kapanır ve yeniden giriş yapmanız gerekir.
          </p>
          <p>
            Yaygın tarayıcılarda çerez yönetimi: Chrome → Ayarlar → Gizlilik ve Güvenlik → Çerezler; Firefox → Ayarlar →
            Gizlilik ve Güvenlik → Çerezler ve Site Verileri; Safari → Tercihler → Gizlilik.
          </p>
        </>
      ),
    },
    {
      heading: "Daha fazla bilgi",
      body: (
        <p>
          Kişisel verilerinizin nasıl işlendiği hakkında ayrıntılı bilgi için{" "}
          <a href={LEGAL_ROUTES.privacy} className="underline underline-offset-4">
            KVKK Aydınlatma Metni
          </a>
          'ni inceleyebilirsiniz. Sorularınız için uygulama içindeki Profilim → Kişisel Verilerim bölümünü veya{" "}
          <a href={SEO.routes.home} className="underline underline-offset-4">
            iletişim kanallarımızı
          </a>{" "}
          kullanabilirsiniz.
        </p>
      ),
    },
  ];

  return (
    <LegalDocument
      title="Çerez Politikası"
      description="Platformun hangi çerezleri neden kullandığı ve bunları nasıl yönetebileceğiniz."
      path={LEGAL_ROUTES.cookies}
      sections={sections}
    />
  );
}

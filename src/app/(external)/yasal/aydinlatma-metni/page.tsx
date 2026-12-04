import type { Metadata } from "next";

import { LEGAL_MODIFIED_TIME } from "@/config/legal";
import { SEO } from "@/config/seo";
import { createPageMetadata } from "@/lib/seo/metadata";

import { LegalDocument, type LegalSection } from "../_components/legal-document";
import { legalEntity } from "../_components/legal-entity";

export const metadata: Metadata = createPageMetadata({
  title: "KVKK Aydınlatma Metni",
  description:
    "6698 sayılı KVKK kapsamında kişisel verilerin hangi amaçla, hangi hukuki sebeple işlendiği, aktarımı, saklama süresi ve haklarınız.",
  path: SEO.routes.privacy,
  keywords: ["KVKK aydınlatma metni", "kişisel verilerin korunması", "veri sorumlusu", "muhasebe yazılımı KVKK"],
  type: "article",
  modifiedTime: LEGAL_MODIFIED_TIME,
});

export default function PrivacyNoticePage() {
  const entity = legalEntity();
  const contact = entity.email ? (
    <a href={`mailto:${entity.email}`} className="underline underline-offset-4">
      {entity.email}
    </a>
  ) : (
    "uygulama içindeki Profilim → Kişisel Verilerim bölümü"
  );

  const sections: LegalSection[] = [
    {
      heading: "Veri sorumlusu",
      body: (
        <>
          <p>
            Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu'nun (KVKK) 10. maddesi uyarınca {entity.name} (
            {entity.site}) tarafından, platform hesabı açan ve kullanan kişileri bilgilendirmek amacıyla hazırlanmıştır.
          </p>
          {entity.address ? <p>Adres: {entity.address}</p> : null}
          <p>İletişim: {contact}</p>
        </>
      ),
    },
    {
      heading: "Roller: platform ve abone firma",
      body: (
        <p>
          Kullanıcı hesabınıza ait veriler (ad soyad, e-posta, oturum ve güvenlik kayıtları) bakımından platform veri
          sorumlusudur. Abone firmanın uygulamaya girdiği iş verileri (cari kartlar, faturalar, personel, kasa/banka
          kayıtları vb.) bakımından ise veri sorumlusu ilgili firmadır; platform bu verileri firma adına ve onun
          talimatıyla, veri işleyen sıfatıyla işler. Bu verilere ilişkin talepler öncelikle ilgili firmaya
          yöneltilmelidir.
        </p>
      ),
    },
    {
      heading: "İşlenen kişisel veriler",
      body: (
        <ul>
          <li>Kimlik ve iletişim: ad soyad, e-posta adresi.</li>
          <li>Hesap ve yetki: bağlı olduğunuz firma, rolünüz, hesabın etkin olup olmadığı.</li>
          <li>
            İşlem güvenliği: şifreniz (yalnızca geri döndürülemez özet olarak), oturum açma zamanları, oturuma ait IP
            adresi ve tarayıcı bilgisi, uygulamada yaptığınız oluşturma/güncelleme/silme işlemlerinin kaydı.
          </li>
          <li>Tercihler: tema ve görünüm ayarları.</li>
          <li>Yasal metin onayı: metinleri okuduğunuzu beyan ettiğiniz an ve metin sürümü.</li>
        </ul>
      ),
    },
    {
      heading: "İşleme amaçları ve hukuki sebepler",
      body: (
        <ul>
          <li>
            Hesabın açılması, kimlik doğrulama ve hizmetin sunulması — KVKK m.5/2-(c): sözleşmenin kurulması ve ifası.
          </li>
          <li>
            Hesap ve sistem güvenliğinin sağlanması, yetkisiz erişimin önlenmesi, işlem kayıtlarının tutulması — KVKK
            m.5/2-(f): meşru menfaat; ilgili mevzuattaki yükümlülükler için m.5/2-(ç).
          </li>
          <li>Destek taleplerinin ve KVKK başvurularının yanıtlanması — KVKK m.5/2-(c) ve (ç).</li>
        </ul>
      ),
    },
    {
      heading: "Toplama yöntemi",
      body: (
        <p>
          Veriler kayıt, davet ve profil formları ile uygulamayı kullanmanız sırasında elektronik ortamda, kısmen
          otomatik yollarla (oturum ve işlem kayıtları) toplanır.
        </p>
      ),
    },
    {
      heading: "Aktarım",
      body: (
        <>
          <p>Kişisel veriler yalnızca yukarıdaki amaçlar için gerekli olduğu ölçüde şu alıcılara aktarılabilir:</p>
          <ul>
            <li>Sunucu barındırma hizmeti sağlayıcısı (sunucular Avrupa Birliği'nde, Almanya'dadır).</li>
            <li>E-posta gönderim hizmeti sağlayıcısı (doğrulama, davet ve şifre e-postaları için).</li>
            <li>
              Yapay zekâ asistanı etkinse, yazdığınız soru metni sorguya dönüştürülmek üzere dil modeli sağlayıcısına
              iletilir; firma kayıtları bu sağlayıcıya gönderilmez. Soru alanına kişisel veri yazmamanızı öneririz.
            </li>
            <li>Kanunen yetkili kamu kurum ve kuruluşları (yasal zorunluluk hâlinde).</li>
          </ul>
          <p>
            Yurt dışında bulunan hizmet sağlayıcılarına yapılan aktarımlar KVKK'nın 9. maddesinde öngörülen usul ve
            güvencelere uygun olarak gerçekleştirilir.
          </p>
        </>
      ),
    },
    {
      heading: "Saklama süresi",
      body: (
        <p>
          Hesap verileri hesap etkin olduğu sürece; işlem ve güvenlik kayıtları ilgili mevzuatta öngörülen ya da
          güvenlik amacının gerektirdiği süre boyunca saklanır, süre sonunda silinir, yok edilir veya anonim hâle
          getirilir. Abone firmanın muhasebe kayıtlarının yasal saklama süreleri (Vergi Usul Kanunu, Türk Ticaret
          Kanunu) firmanın sorumluluğundadır.
        </p>
      ),
    },
    {
      heading: "Çerezler",
      body: (
        <p>
          Uygulama yalnızca hizmetin çalışması için zorunlu çerezleri kullanır: oturum çerezi ve tema/görünüm
          tercihleri. Analitik veya reklam amaçlı çerez kullanılmaz.
        </p>
      ),
    },
    {
      heading: "Haklarınız (KVKK m.11)",
      body: (
        <>
          <ul>
            <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse bilgi talep etme,</li>
            <li>İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,</li>
            <li>Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
            <li>Eksik veya yanlış işlenmişse düzeltilmesini, KVKK m.7 şartlarıyla silinmesini isteme,</li>
            <li>Bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme,</li>
            <li>Münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme,</li>
            <li>Kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini talep etme.</li>
          </ul>
          <p>
            Başvurularınızı {contact} üzerinden iletebilirsiniz. Uygulamada oturum açmışsanız Profilim → Kişisel
            Verilerim bölümünden verilerinizi indirebilir ve silme talebi oluşturabilirsiniz. Başvurular en geç 30 gün
            içinde sonuçlandırılır.
          </p>
        </>
      ),
    },
  ];

  return (
    <LegalDocument
      title="KVKK Aydınlatma Metni"
      description="Kişisel verilerinizin hangi amaçla, hangi hukuki sebeple işlendiği ve haklarınız."
      path={SEO.routes.privacy}
      sections={sections}
    />
  );
}

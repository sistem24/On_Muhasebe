# SEO, Meta ve Paylaşım Stratejisi

> Son güncelleme: 2026-12-04 · Kapsam: Landing (`/`), yasal metinler, teknik SEO, yapılandırılmış veri ve ölçüm.

Bu belge, OnMuhasebe'nin arama motorlarında doğru sayfalarla görünmesi, paylaşım kartlarının tutarlı olması ve
teknik SEO borcunun oluşmaması için izlenecek kuralları tanımlar. Uygulama tarafındaki tek kaynak
`src/config/seo.ts` ve `src/lib/seo/` altındaki yardımcılardır.

---

## 1. İlkeler

1. **Tek kaynak:** Başlık, açıklama, anahtar kelime ve JSON-LD metinleri sayfalara dağıtılmaz. Landing içeriği
   `src/app/(external)/_components/landing-content.ts`, site geneli sabitler `src/config/seo.ts` içinde tutulur.
2. **Herkese açık olan indekslenir:** Yalnızca Landing ve yasal metinler taranabilir. Panel, kimlik doğrulama,
   kurulum, API ve hata sayfaları `noindex` döner.
3. **Uydurma veri yok:** Fiyat, müşteri sayısı, tasarruf oranı, sertifika gibi doğrulanamayan iddialar meta
   açıklamasına, SSS'ye veya yapılandırılmış veriye yazılmaz. e-Fatura gibi henüz canlı olmayan özellikler
   "yol haritasında" veya "test modunda" olarak açıkça belirtilir.
4. **Türkçe ve `tr-TR`:** Tüm meta metinleri Türkçedir; dil `tr-TR`, para/tarih biçimi `tr-TR`'dir.
5. **Tek `h1`:** Her sayfada tam olarak bir `h1` vardır ve `PageHeader` üretir. Landing hero'su `display`,
   diğer sayfalar `pageTitle` rolünü kullanır.
6. **Tipografi rolleri:** Landing'de `text-display` / `text-lead`, diğer metinlerde `text-page-title`,
   `text-section-title`, `text-card-title`, `text-body`, `text-caption`, `text-overline` kullanılır. Keyfi
   `text-[13px]` veya ham palet rengi yazılmaz (`npm run check:typography`).

---

## 2. Marka, alan adı ve ortam

| Değişken | Amaç | Not |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Kanonik kök adres, `metadataBase`, sitemap, OG URL'leri | Üretimde `https://muhasebecim.pro` gibi **www'suz** kök adres |
| `SEO_BLOCK_INDEXING` | Ön yayın/kapalı beta sırasında tüm siteyi kapatır | `"true"` iken `robots.txt` ve meta `noindex`; canlıya çıkarken `"false"` |
| `GOOGLE_SITE_VERIFICATION` | Search Console HTML doğrulaması | Opsiyonel; `<meta name="google-site-verification">` üretir |
| `YANDEX_VERIFICATION` | Yandex Webmaster doğrulaması | Opsiyonel |
| `BING_SITE_VERIFICATION` | Bing Webmaster doğrulaması | `msvalidate.01` meta etiketi |
| `LEGAL_CONTACT_EMAIL` | Footer ve yasal metinlerde iletişim | Tanımlıysa gösterilir |

**Kanonik alan adı kuralı:** `www` → kök alan adına 301 yönlendirmesi Nginx'te yapılır. Canonical, sitemap ve
OG URL'leri her zaman `NEXT_PUBLIC_APP_URL` değerini kullanır; bu yüzden değer sonunda `/` olmadan ve www'suz
tutulmalıdır.

**Ön yayın:** Sunucu parola/IP korumalıyken `SEO_BLOCK_INDEXING="true"` bırakılır. Site herkese açıldığında:
1. `SEO_BLOCK_INDEXING="false"` yapılır,
2. Nginx'teki `X-Robots-Tag: noindex` başlığı kaldırılır,
3. `sitemap.xml` ve `robots.txt` yeniden kontrol edilir.

---

## 3. URL mimarisi ve indeksleme haritası

| Yol | Amaç | İndeks | Canonical | Not |
|---|---|---|---|---|
| `/` | Landing | ✅ | `/` | Tek `h1`, FAQ + SoftwareApplication + ItemList |
| `/yasal/aydinlatma-metni` | KVKK aydınlatma | ✅ | kendisi | `WebPage` + `BreadcrumbList` |
| `/yasal/kullanim-kosullari` | Kullanım koşulları | ✅ | kendisi | `WebPage` + `BreadcrumbList` |
| `/auth/v2/*` | Giriş, kayıt, şifre | ❌ | yok | `noindex, follow: false` |
| `/onboarding` | Firma kurulumu | ❌ | yok | Oturum sonrası |
| `/dashboard/*` | Tenant paneli | ❌ | sayfa kendi canonical'ı | Layout'tan `noindex` |
| `/admin/*` (planlı) | Platform yönetimi | ❌ | yok | Eklenince layout `noindex` olmalı |
| `/api/*` | API | ❌ | yok | `robots.txt` ile kapalı |
| `/unauthorized` | Yetki hatası | ❌ | yok | `noindex` |
| 404 | Bulunamadı | ❌ | yok | Ana sayfaya dönüş |

`src/app/robots.ts` panel, auth, API, onboarding ve admin yollarını kapatır; `src/app/sitemap.ts` yalnızca
yukarıdaki üç herkese açık sayfayı listeler. **Yeni bir pazarlama sayfası açıldığında sitemap'e eklenmeden
yayına alınmaz.**

---

## 4. Meta yazım kuralları

### Başlık

- Ana sayfa: `OnMuhasebe — Ön Muhasebe, Cari, Stok ve Fatura Programı` (mutlak başlık, şablon uygulanmaz).
- Alt sayfalar: `KVKK Aydınlatma Metni | OnMuhasebe` (şablon `(external)/layout.tsx` içinde).
- Uzunluk hedefi: **50–60 karakter**. Marka adı sonda bir kez bulunur.
- Anahtar kelime başta; tıklama tuzağı ifadeler ("en iyi", "1 numara") kullanılmaz.
- Panel başlıkları SEO için değil kullanıcı yönlendirmesi içindir; kendi marka ekini taşır.

### Açıklama

- Uzunluk hedefi: **140–160 karakter**.
- İlk cümle ürünün ne yaptığını, ikinci cümle farkı (çok kiracılı, kuruş hassasiyeti, KVKK) söyler.
- Fiyat, ücretsiz süre veya müşteri sayısı gibi doğrulanamayan vaatler yazılmaz.
- Her sayfanın açıklaması benzersizdir; şablon cümle kopyalanmaz.

### Anahtar kelime haritası

| Küme | Örnek sorgular | Hedef sayfa | Kullanım |
|---|---|---|---|
| Marka | `onmuhasebe`, `on muhasebe programı` | `/` | Başlık, Organization, WebSite |
| Çekirdek | `ön muhasebe programı`, `bulut ön muhasebe`, `kobi muhasebe yazılımı` | `/` | H1, açıklama, Hero |
| Modül | `cari hesap takibi`, `stok takip programı`, `fatura programı`, `kasa banka takibi` | `/` | Özellik ve modül bölümleri |
| Finans | `KDV tevkifatı hesaplama`, `dövizli fatura`, `çek senet takibi`, `cari yaşlandırma` | `/` | Özellik metinleri, SSS |
| Güven | `çok kullanıcılı muhasebe`, `KVKK uyumlu muhasebe`, `rol bazlı yetki` | `/` | Güvenlik bölümü, SSS |
| Sektör | `inşaat ön muhasebe`, `üretim stok takibi`, `toptan satış cari takip` | `/` | "Kimler için" bölümü |
| Yasal | `kvkk aydınlatma metni`, `saas kullanım koşulları` | `/yasal/*` | Başlık ve açıklama |

Blog veya alt ürün sayfaları açıldığında küme başına tek sayfa hedeflenir; aynı anahtar kelimeyle iki sayfa
yaratılmaz (kanibalizasyon).

### Open Graph ve Twitter

- Görsel: `src/app/opengraph-image.tsx` ile üretilen **1200×630 PNG**.
- `og:locale = tr_TR`, `og:type = website` (yasal metinlerde `article`).
- `twitter:card = summary_large_image`.
- Başlık/açıklama sayfa meta verisiyle aynıdır; ayrı metin yazılmaz.
- Görselde fiyat, kampanya veya kişi fotoğrafı yoktur; marka, vaat ve modül listesi bulunur.

---

## 5. Sayfa bazlı meta tablosu

| Sayfa | Başlık | Açıklama odağı |
|---|---|---|
| `/` | OnMuhasebe — Ön Muhasebe, Cari, Stok ve Fatura Programı | Cari, stok, fatura, kasa/banka ve raporlama; çok kiracılı, KVKK uyumlu |
| `/yasal/aydinlatma-metni` | KVKK Aydınlatma Metni | Veri sorumlusu, işleme amacı, aktarım, saklama, m.11 hakları |
| `/yasal/kullanim-kosullari` | Kullanım Koşulları | Taraflar, hizmetin niteliği, abonelik, sorumluluk |
| `/auth/v2/login` | Giriş Yap | İndeks dışı |
| `/auth/v2/register` | Firma Kaydı | İndeks dışı |
| `/auth/v2/forgot-password` | Şifremi Unuttum | İndeks dışı |
| `/auth/v2/reset-password` | Şifre Belirle | İndeks dışı |
| `/onboarding` | Firma Kurulumu | İndeks dışı |
| `/dashboard/*` | Modül adı | İndeks dışı; kullanıcı yönlendirmesi |

Meta veri üretmek için:

```ts
import { createPageMetadata } from "@/lib/seo/metadata";
import { SEO } from "@/config/seo";

export const metadata = createPageMetadata({
  title: "Yeni sayfa başlığı",
  description: "140-160 karakterlik, benzersiz açıklama.",
  path: "/yeni-sayfa",
  keywords: ["birincil anahtar kelime", "ikincil anahtar kelime"],
  type: "article", // blog/haber için; landing ve ürün sayfaları "website"
  modifiedTime: "2026-12-04T12:00:00+03:00", // yalnız article
});
```

`path` her zaman kök göreli ve sondaki `/` olmadan verilir. Ana sayfa gibi şablon istemeyen başlıklarda
`absoluteTitle: true` kullanılır.

---

## 6. Yapılandırılmış veri

| Şema | Nerede | Kaynak |
|---|---|---|
| `Organization` | `(external)/layout.tsx` | `src/lib/seo/structured-data.ts` |
| `WebSite` | `(external)/layout.tsx` | aynı |
| `SoftwareApplication` | Landing | `FEATURES` başlıkları |
| `FAQPage` | Landing | `FAQ_ITEMS` (arayüzle aynı) |
| `ItemList` | Landing | `AVAILABLE_MODULES` |
| `WebPage` | Yasal sayfalar | `LegalDocument` |
| `BreadcrumbList` | Yasal sayfalar | `legalBreadcrumbs` |

Kurallar:

- Soru-cevap metni arayüzde görünmüyorsa JSON-LD'ye eklenmez. `FAQ_ITEMS` tek kaynaktır.
- Fiyat/abonelik bilgisi kesinleşmeden `SoftwareApplication.offers` eklenmez. Planlar yayınlandığında
  `offers` (fiyat, para birimi, kullanım koşulu) eklenebilir.
- `aggregateRating` yalnızca gerçek, doğrulanabilir puanlar varsa kullanılır; şimdilik yok.
- JSON-LD `<` karakteri `serializeJsonLd` ile `\u003c` yapılır (XSS koruması).
- Doğrulama: [Rich Results Test](https://search.google.com/test/rich-results) ve
  [Schema Markup Validator](https://validator.schema.org/).

---

## 7. Teknik SEO kontrol listesi

### Dosya ve rota düzeni

- [x] `src/app/sitemap.ts` — yalnızca herkese açık sayfalar, `lastModified`, `changeFrequency`, `priority`, OG görseli
- [x] `src/app/robots.ts` — panel/auth/API kapalı, sitemap + host bildirimi, `Content-Signal`
- [x] `src/app/llms.txt/route.ts` — yapay zekâ tarayıcıları için kapsam ve sınır özeti
- [x] `src/app/manifest.ts` — PWA adı, kısa ad, tema rengi, ikonlar
- [x] `src/app/icon.tsx` — çok boyutlu PNG favicon (16–512)
- [x] `src/app/apple-icon.tsx` — 180×180 PNG (Apple dokunma simgesi)
- [x] `src/app/opengraph-image.tsx` — 1200×630 PNG
- [x] `src/app/not-found.tsx` — ana sayfaya dönüş (404 durum kodu arama motoru tarafından indekslenmez)
- [x] `viewport` — `width=device-width`, `initialScale=1`, açık/koyu tema renkleri
- [x] `metadataBase` — göreli canonical/OG URL'lerinin doğru mutlaklaşması

### Başlıklar ve canonical

- [x] Landing canonical `https://<kök>/`
- [x] Yasal sayfalar kendi canonical'ı
- [x] `www` → kök 301 (Nginx)
- [x] HTTP → HTTPS (Nginx + Let's Encrypt)
- [x] `Referrer-Policy: strict-origin-when-cross-origin`
- [x] `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`
- [x] CSP, HSTS (canlıda `HSTS_MAX_AGE` ile)

### Performans / Core Web Vitals

- Landing statik sunulur; görsel üretimi (OG/apple icon) derleme/istek anında yapılır.
- Hero'da büyük fotoğraf yoktur; LCP metin/başlıktır.
- OG görseli 1200×630 ve tek görseldir; sayfa içi ağır medya eklenmez.
- Yeni görsel eklenecekse `next/image`, boyut ve `loading="lazy"` (LCP görseli hariç) kullanılır.
- Yazı tipleri `next/font` ile yerel sunulur (`src/lib/fonts/registry.ts`).
- Gizli panel ekranları arama motoruna kapalı olduğundan bütçe Landing'e ayrılır.

### İçerik ve erişilebilirlik

- [x] Tek `h1`, sıralı `h2/h3`
- [x] Anlamlı `aria-label` (bölümler, menüler, footer)
- [x] "İçeriğe geç" bağlantısı
- [x] `<details>/<summary>` ile klavye erişilebilir SSS
- [x] Görünür `focus-visible` stilleri
- [x] Renk tek başına anlam taşımaz (ikon + metin)
- [x] Tüm bağlantılar gerçek hedeflere gider (ölü `/dashboard` bağlantısı yok)

---

## 8. İçerik planı (yayın sonrası)

Landing tek başına uzun kuyruk sorguları taşıyamaz. Aşağıdaki sayfalar, aynı tasarım sistemi ve
`createPageMetadata` ile açılır. Her sayfa tek bir soru kümesini hedefler:

| Öncelik | Sayfa | Hedef sorgu | İçerik iskeleti |
|---|---|---|---|
| 1 | `/ozellikler/cari-hesap` | cari hesap takibi, cari ekstre | Ekstre, yaşlandırma, mutabakat, döviz |
| 2 | `/ozellikler/stok` | stok takip programı, kritik stok | Kart, hareket, eksi stok, sayım |
| 3 | `/ozellikler/fatura` | fatura programı, KDV tevkifatı | Satır, iskonto, tevkifat, döviz, iptal |
| 4 | `/ozellikler/kasa-banka` | kasa banka takibi, çek portföyü | Virman, çek durumları, döviz |
| 5 | `/rehber/on-muhasebe-nedir` | ön muhasebe nedir | Tanım, farklar, mali müşavir ilişkisi |
| 6 | `/rehber/kdv-tevkifati` | KDV tevkifatı hesaplama | Oran, örnek hesap, SSS |
| 7 | `/sektor/insaat` | inşaat ön muhasebe | Proje gideri, taşeron cari, çek |
| 8 | `/sektor/uretim` | üretim stok takibi | Reçete, hammadde, maliyet |

Kurallar:

- Her sayfa **tek** birincil anahtar kelime kümesine odaklanır.
- Sayfalar arasında iç bağlantı kurulur (Landing ↔ modül ↔ rehber).
- Rehber içerikleri hukuki/vergisel tavsiye değildir; her sayfada bu uyarı bulunur.
- Fiyat sayfası ancak planlar kesinleştiğinde açılır; o zamana kadar SSS'de "duyurulacak" denir.

---

## 9. Ölçüm ve doğrulama

1. **Yayın öncesi**
   - `curl -I https://<kök>/` → 200, HTTPS, HSTS, CSP
   - `curl https://<kök>/robots.txt` → panel kapalı, sitemap doğru
   - `curl https://<kök>/sitemap.xml` → yalnızca 3 URL
   - `curl https://<kök>/opengraph-image` → `image/png`
   - Rich Results Test: Organization, WebSite, SoftwareApplication, FAQPage hatasız
   - Lighthouse (mobil): Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO = 100
2. **Search Console**
   - Alan adı mülkü + `GOOGLE_SITE_VERIFICATION` (veya DNS TXT)
   - `sitemap.xml` gönderimi
   - "Sayfalar" raporunda panel/auth URL'si **görünmemeli**
3. **Bing Webmaster / Yandex Webmaster** — aynı sitemap, `msvalidate.01` doğrulaması
4. **İzleme**
   - Haftalık: indekslenen sayfa sayısı, sorgular, tıklama/izlenme
   - Aylık: Core Web Vitals (alan verisi), 404/5xx, canonical uyarıları
   - Yeni sayfa yayınından sonra 48 saat içinde indeks kontrolü

> Not: Mevcut KVKK metni yalnızca zorunlu çerezleri ve analitik kullanılmadığını beyan eder. GA4, Clarity veya
> benzeri bir izleme eklenirse **önce** çerez politikası ve açık rıza akışı güncellenmelidir. Search Console
> doğrulaması çerez gerektirmez.

---

## 10. Yeni sayfa ekleme prosedürü

1. Sayfayı `src/app/(external)/<yol>/page.tsx` altında aç; `page.tsx` yalnızca birleştirme yapsın.
2. `createPageMetadata` ile başlık, açıklama, `path`, anahtar kelimeler ve `modifiedTime` ver.
3. İçeriği `_components/` altına böl; her sayfada tek `h1` (`PageHeader`), sıralı başlıklar kullan.
4. Herkese açık sayfaysa `src/app/sitemap.ts` içine `path`, `changeFrequency`, `priority` ekle.
5. Sayfaya özgü JSON-LD varsa `src/lib/seo/structured-data.ts` içine builder ekle; veriyi arayüzle aynı
   kaynaktan besle.
6. `npm run check:typography` ve `npm run check:tenant` çalıştır; `noindex` gerekiyorsa layout/page meta
   verisinde `PRIVATE_AREA_METADATA` kullan.
7. Yayın sonrası URL'yi Search Console "URL Denetimi" ile test et ve indeksleme iste.

---

## 11. Riskler ve açık işler

- ⚖️ Yasal metinler hukukçu incelemesinden geçmeli; `LEGAL_ENTITY_NAME`, `LEGAL_ENTITY_ADDRESS`,
  `LEGAL_CONTACT_EMAIL` doldurulmalı. Meta açıklamaları hukuki metin yerine geçmez.
- 💰 Fiyat/plan sayfası yok. Planlar netleşmeden fiyat içeren meta veya `Offer` şeması eklenmemeli.
- 🧾 e-Fatura entegrasyonu özel entegratör sözleşmesine bağlı. "e-Fatura gönderin" gibi kesin ifadeler
  kullanılmamalı; mevcut metin "adaptör / test modu" diyor.
- 🌍 Barındırma ve e-posta sağlayıcıları yurt dışında; KVKK m.9 aktarım süreci tamamlanmadan Landing'de
  "verileriniz yalnızca Türkiye'de" gibi bir ifade kullanılmamalı.
- 📈 Analitik yok. Trafik ölçümü eklenirse çerez onayı ve aydınlatma metni güncellenmeli.
- 🔁 `www` ve kök alan adı aynı içeriği sunmamalı; Nginx 301 kuralı korunmalı.
- 🧱 Yeni bir herkese açık sayfa `noindex` bir layout altında açılırsa indekslenmez; yerleşimini kontrol edin.

---

## 12. Dosya haritası

| Dosya | Görev |
|---|---|
| `src/config/seo.ts` | Marka, başlık, açıklama, anahtar kelimeler, OG/logo, bölümler, rotalar |
| `src/lib/seo/metadata.ts` | `createPageMetadata`, `PRIVATE_AREA_METADATA` |
| `src/lib/seo/structured-data.ts` | Organization, WebSite, SoftwareApplication, FAQPage, ItemList, WebPage, BreadcrumbList |
| `src/lib/seo/json-ld.tsx` | Kaçırılmış JSON-LD betiği |
| `src/app/layout.tsx` | Kök meta, viewport, doğrulama, robots varsayılanı |
| `src/app/(external)/layout.tsx` | Landing başlık şablonu + Organization/WebSite |
| `src/app/(external)/page.tsx` | Landing meta ve bölüm birleşimi |
| `src/app/(external)/_components/landing-content.ts` | Özellik, modül, SSS, güvenlik, sektör metinleri |
| `src/app/(external)/_components/landing-json-ld.tsx` | Landing'e özgü JSON-LD |
| `src/app/(external)/yasal/_components/legal-document.tsx` | Yasal sayfa kabuğu + WebPage/Breadcrumb |
| `src/app/sitemap.ts` | Herkese açık URL listesi |
| `src/app/robots.ts` | Tarama kuralları |
| `src/app/llms.txt/route.ts` | Yapay zekâ tarayıcıları için kapsam/sınır özeti |
| `src/app/manifest.ts` | Web uygulaması manifesti |
| `src/app/opengraph-image.tsx` | 1200×630 paylaşım görseli |
| `src/app/apple-icon.tsx` | 180×180 Apple simgesi; Organization şemasında logo |
| `src/app/icon.tsx` | 16–512 px PNG favicon (AppLogo'dan üretilir) |
| `public/logo.svg` | Manifest için kare SVG logo |
| `src/app/not-found.tsx` | 404 sayfası (ana sayfaya dönüş) |

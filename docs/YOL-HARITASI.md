# Ön Muhasebe SaaS — Canlıya Çıkış Yol Haritası

> Hazırlanma: 2026-12-03 · Kapsam: Tenant → Landing → Admin · Yayın: Sanal sunucu (VPS) + GitHub, Vercel ve Docker yok.

---

## 0. Mevcut Durum Analizi (Özet)

### 0.1 Şablon ilişkisi
- `D:\Projeler\SABLON_PROJE` = **Studio Admin** (`arhamkhnz/next-shadcn-admin-dashboard`), Next.js 16 + React 19 + Tailwind v4 + shadcn `radix-nova`.
- `06-OnMuhasebe` bu şablonun çatallanmış hâli. Şablonun kabuğu (sidebar, header, layout controls, tema presetleri, `(external)` landing, `auth/v2`) korunmuş; demo ekranlar (chat, mail, kanban, crypto, academy, legacy v1 vb.) silinmiş, yerine ön muhasebe modülleri eklenmiş. **Şablona sadakat açısından doğru yol üzerinde.**

### 0.2 Var olanlar (güçlü yanlar)
| Alan | Durum |
|---|---|
| Teknoloji | Next 16.5, React 19.3, TS 6, Tailwind 4, Prisma 7.10 (`@prisma/adapter-pg`), PostgreSQL 18 (yerelde kurulu), Better Auth 1.7, Zod 4, Biome 2 |
| Veri modeli | `prisma/schema.prisma` 1.222 satır: Tenant, User/Session (Better Auth), Role/Permission (RBAC), AuditLog, Kasa/Banka/Çek, Cari + Mutabakat, Stok + Fiyat geçmişi, Teklif/Sipariş/İrsaliye/Fatura, e-Belge, Personel/Puantaj/İzin, Araç/Varlık, Üretim (BOM). Para alanları `Decimal` (73 alan, `Float` yok) ✅ |
| Tenant modülleri | 14 ekran, her birinde Prisma kullanan `actions.ts`: finance, crm, products, invoice, e-documents, logistics, production, hr, calendar, assets, settings, users, roles, analytics/executive |
| Altyapı | `tenant-context.ts` (oturum + tenant + izin), `rbac.ts`, `audit.ts`, `tenant-provisioning.ts`, PDF/Excel/PPTX dışa aktarım, e-entegratör adaptörü iskeleti, mailer |
| Tasarım sistemi | `--fs-*` tipografi token'ları (`globals.css`), `Typography` ve `PageHeader` ortak bileşenleri, 10 tema preseti |

### 0.3 Eksikler ve riskler (yayına engel olanlar ❗)
1. ❗ **Git deposu yanlış yere bakıyor:** `origin` = şablonun yazarının deposu. 354 dosya commit edilmemiş. Kendi GitHub deponuz yok.
2. ❗ **Migration yok:** `prisma/migrations` klasörü yok (yalnızca `db push`). Canlıda güvenli şema güncellemesi için migration geçmişi şart.
3. ❗ **Sahte veri sızıntısı:** `dashboard/default/page.tsx`, DB/oturum yoksa uydurma rakamlar (485.000 ₺ satış vb.) gösteriyor. Canlıda kabul edilemez.
4. ❗ **Şablondan kalma mock bileşenler:** `invoice/_components/*` (şablonun fatura demo’su), `hr/*` grafik kartları, `crm/opportunities-*`, `products/add-product-drawer`, `default/subscriber-overview` hâlâ `data.json`/`data.ts` kullanıyor.
5. ❗ **Rota koruması yok:** `src/proxy.ts` devre dışı (`proxy.disabled.ts`). Koruma sadece sayfa içi `requireTenantContext` ile; API rotaları ve server action’lar tek tek denetlenmeli.
6. ❗ **Auth eksikleri:** Şifre sıfırlama, e-posta doğrulama, kullanıcı daveti, oturum açma hız sınırı yok.
7. ❗ **Platform Admin (süper yönetici) yok:** Tenant listesi, plan/abonelik, askıya alma vb. hiçbir şey yok; şemada `Plan`/`Subscription` modeli yok.
8. **Tipografi tutarsızlığı:** `PageHeader` yalnızca 15 dosyada; `src/app` içinde 502 ham `text-sm/lg/...`, 13 keyfi `text-[..px]`, 6 sabit hex renk.
9. **Dağıtım artıkları:** `package.json` → `deploy` Cloudflare (opennext) betiği; `.gitignore` `*.sh` dosyalarını yok sayıyor (dağıtım betiklerimiz depoya girmez).
10. **Gereksinim belgesi eksik:** `D:\Projeler\OnMuhasebe\Docs\ai_studio_code.txt` diskte bulunamadı (tüm D: tarandı). Plan, mevcut kod ve şemadan çıkarılan kapsama göre yazıldı; belge gelince Faz 3 kapsamı onunla hizalanacak.

---

## 1. Mimari Kararlar

| Karar | Seçim | Gerekçe |
|---|---|---|
| Uygulama sayısı | **Tek Next.js uygulaması**, üç yüzey: `/` Landing, `/dashboard/*` Tenant, `/admin/*` Platform Admin | Tek tasarım sistemi + tek `globals.css` + aynı `Typography`/`PageHeader` ⇒ üç yüzey arasında tutarlılık *yapısal olarak* garanti. Tek build, tek deploy. |
| Alan adı | `ornek.com` (landing), `app.ornek.com` (tenant), `admin.ornek.com` (admin) — Nginx + `proxy.ts` ile host’a göre yönlendirme. İlk aşamada tek alan adı + yollar da olur. | Kurumsal görünüm, admin’i ayrı IP kısıtlamasıyla koruma imkânı |
| Tenant izolasyonu | Paylaşılan DB, her tabloda `tenantId` + Prisma Client extension ile zorunlu filtre | Mevcut şemaya uygun, VPS’te tek PostgreSQL yeterli |
| Para | `Decimal(18,2)` + sunucu tarafında hesap; istemcide yalnızca biçimlendirme | Kuruş kaybı olmaması |
| Çalıştırma | `next build` → `next start` → **PM2** (veya systemd) + **Nginx** ters vekil + **Let’s Encrypt** | Docker/Vercel olmadan sade ve sağlam |
| CI/CD | **GitHub Actions**: lint + typecheck + build → SSH ile VPS’e deploy betiği | GitHub zorunluluğu karşılanır |

---

## 2. Fazlar

Her faz sonunda: commit + GitHub’a push + kısa demo/ekran görüntüsü + onayınız.

### FAZ 0 — Temel ve güvence ✅ (2026-12-03)
- [x] GitHub deposu `sistem24/On_Muhasebe` → `origin`; şablon deposu `upstream`
- [x] Mevcut değişiklikler commit’lendi
- [x] `.gitignore` düzeltmesi (`*.sh` artık yok sayılmıyor; `backups/`, `*.dump` eklendi)
- [x] Cloudflare `deploy` betiği kaldırıldı; `typecheck`, `db:migrate:deploy`, `postinstall: prisma generate` eklendi; `engines.node >= 24`
- [x] Ortam değişkeni doğrulama: `src/lib/env.ts` (Zod) — `prisma.ts`, `mailer.ts`, AI rotaları buradan okuyor; `.env.example` güncel
- [x] Prisma **baseline migration** `prisma/migrations/0_init` (yerel DB ile fark yok, `applied` işaretlendi)
- [x] Seed ikiye ayrıldı: sistem izinleri her ortamda, demo firma yalnızca geliştirmede / `SEED_DEMO=true`
- [x] `biome check` (hata yok, 14 uyarı), `tsc --noEmit`, `next build` yeşil — kullanılmayan şablon dosyası `invoice/_components/invoice.tsx` silindi, 2 tip hatası düzeltildi
- [x] `AGENTS.md` → “OnMuhasebe project rules”
- [x] GitHub Actions CI: `.github/workflows/ci.yml` (check + typecheck + build)
- Not: Çalıştırma `next start` + PM2 ile yapılacak (`standalone` gerekmiyor; sürüm klasörü + `current` bağı ile geri alma).

### FAZ 1 — Ortak tasarım sistemi ve tipografi tutarlılığı ✅ (2026-12-03)
Karar: **Şablona sadık ölçek** (Studio Admin): sayfa başlığı 30px/400, bölüm 18px/600, kart başlığı 16px/500, KPI 24px/600, gövde 14px, tablo 13px, yardımcı 12px, üst etiket 11px BÜYÜK HARF; Landing için display 32–48px ve lead 18px.
- [x] Rol token'ları `globals.css` → `--text-<rol>` (boyut + satır yüksekliği + ağırlık + harf aralığı); kullanıcı yazı ölçeği (sm/md/lg) rollere bağlı
- [x] `src/lib/cn.ts` + `turbopack.resolveAlias`: `cn` artık rol sınıflarını renk sanıp silmiyor (shadcn bileşenleri dâhil)
- [x] `Typography`, `PageHeader` (şablondaki başlık düzeni), yeni `SectionHeader`, `MoneyText size` (table/body/kpi/hero)
- [x] Hiçbir yerden kullanılmayan 66 şablon demo dosyası silindi (İngilizce mock KPI kartları, shipments vb.)
- [x] Tüm ekranlar rollere taşındı: `text-xs/sm` → `text-caption/body`, büyük boyutlar bağlamına göre elle; ham palet renkleri → `success/warning/muted` token'ları
- [x] Bekçi: `npm run check:typography` (`scripts/tipografi-denetim.mjs --strict`) — CI'da; 0 ihlal
- [x] Yan bulgular düzeltildi: auth istemcisi sabit `localhost:3000`'e gidiyordu (artık aynı köken), `-₺0,00` gösterimi, İngilizce kök 404 sayfası
- [x] Seed'e geliştirme için demo yönetici (`.env.example` → `SEED_DEMO_*`)
- Not: `src/components/ui` içindeki shadcn varsayılan boyutları (ör. `CardTitle` 16px) değiştirilmedi; varsayılan ölçekte rollerle birebir aynı.
- Faz 3'e kalan: `profile` ekranı hâlâ şablonun İngilizce mock verisi; `invoice-paper` basılı kağıt olduğu için bilinçli istisna.

### FAZ 2 — Tenant çekirdeği: kimlik, yetki, izolasyon ✅ (2026-12-04)
**Kapatılan güvenlik açıkları**
- [x] **Firma ele geçirme:** Kayıt isteğine `tenantId`/`roleId` yazılabiliyordu → Better Auth alanları `input: false` (istek `FIELD_NOT_ALLOWED` ile reddediliyor, test edildi)
- [x] **Firmalar arası IDOR:** Gider/maaş ödemesi başka firmanın kasa/banka bakiyesini değiştirebiliyordu; 47 id-bazlı güncelleme `tenantId` ile kapsandı; gider kategorisi sahipliği doğrulanıyor
- [x] **Açık e-posta aktarıcısı:** `/api/email/send-document` oturumsuz e-posta gönderiyordu → oturum + `report:read`, HTML kaçışlama, boyut sınırları
- [x] `/api/exports` oturumsuz çalışıyordu → oturum + izin; indirme adları başlık enjeksiyonuna karşı temizleniyor
- [x] AI asistan LLM'in ürettiği SQL'i çalıştırıyordu (`OR 1=1` ile izolasyon aşılabilirdi) → yalnız hazır, firma filtreli sorgu kataloğu; salt-okunur + 5 sn zaman aşımı; istek başına açılan pg havuzu kaldırıldı
- [x] Tercih çerezi action'ları her çerezi yazabiliyordu → yalnız tercih anahtarları
**Kalıcı korumalar**
- [x] Prisma çalışma zamanı koruması (`src/lib/prisma.ts`): tenant modelinde `tenantId`'siz sorgu/oluşturma `TenantScopeError` fırlatır (transaction içinde de); `prismaUnscoped` yalnız auth/provisioning
- [x] Statik tarama `npm run check:tenant` (CI'da)
- [x] `src/proxy.ts`: `/dashboard`, `/onboarding`, `/admin` için oturum çerezi kontrolü + `?next=` (open-redirect korumalı)
- [x] Sayfalardaki tüm önizleme/sahte veri dalları kaldırıldı; her sayfa `requireTenantContext(<izin>)`; API'ler `requireApiTenantContext`
- [x] Menü, kullanıcının rol izinlerine göre süzülüyor; yetkisiz adres → `/unauthorized`, API → 403
- [x] Pasifleştirilen kullanıcının oturumları silinir ve yeni oturum açamaz
**Akışlar**
- [x] Kayıt → (prod'da e-posta doğrulama) → `/onboarding` firma sihirbazı (unvan, vergi dairesi, VKN/TCKN doğrulaması, telefon, e-posta, adres, para birimi) → panel
- [x] Yeni firmada hazır roller: Firma Yöneticisi, Muhasebe Personeli, Görüntüleyici; eşzamanlı çift kurulum engelli
- [x] Şifremi unuttum / şifre belirleme (hesap varlığını sızdırmaz), kullanıcı daveti + "Davet bekliyor" + yeniden gönder
- [x] Better Auth hız sınırları (giriş 5/dk, kayıt, sıfırlama), şifre ≥ 8, Türkçe hata mesajları, şifre sıfırlamada tüm oturumlar kapanır
- [x] `error.tsx` (dashboard + üst seviye, DB erişilemezse açık hata ekranı), `loading.tsx` iskeleti
- [x] Uçtan uca test edildi (yerel): proxy yönlendirme, kayıt→sihirbaz→panel, davet→şifre→giriş, rol menüsü, yetkisiz sayfa/API; test verileri silindi
**Sonraki fazlara notlar**
- Faz 3: iş alanı bileşenlerindeki artık hep `true` gelen `dbReady` prop'ları ve "Önizleme Modu" dalları modül modül temizlenecek; tüm `create` çağrılarında istemciden gelen yabancı anahtarlar (cari, ürün, kasa…) firma kapsamında doğrulanacak; panel kısayol düğmeleri izne göre gizlenecek
- Faz 5: SMTP/Resend production'da zorunlu (doğrulama ve davet); Nginx `X-Forwarded-For` iletmeli (hız sınırı IP'si); PM2 tek süreç (hız sınırı bellekte)
- AI serbest sorgu ancak PostgreSQL RLS kurulduktan sonra yeniden açılabilir
- Yerel not: `.env` içindeki `BETTER_AUTH_URL`/`NEXT_PUBLIC_APP_URL` dev sunucusunun portuyla aynı olmalı (e-posta bağlantıları bu adresle üretilir)

### FAZ 3 — Tenant modülleri: ön muhasebe işlevselliği ✅ 3A tamam (2026-12-04)
Her modül için **Bitti Tanımı**: gerçek veri (mock yok) · Zod doğrulama · izin kontrolü · boş/yükleniyor/hata durumları · Türkçe sayı/tarih biçimi · audit log.

**Muhasebe çekirdeği (`src/lib/accounting`) ✅** — 30 birim testi + gerçek DB'de geri alınan 23 adımlı duman testi (`npm run test:smoke`)
- [x] `money.ts`: decimal.js-light, kuruş hassasiyeti, ROUND_HALF_UP (float yok)
- [x] `invoice-calc.ts`: satır bazında yuvarlama, iskonto, KDV, **KDV tevkifatı** (x/10), ödenecek tutar, döviz → cari dövizi
- [x] `invoice-posting.ts`: **GİB seri numarası** (FTR2026000000001, kilitli sayaç, reddedilen fatura numara tüketmez), stok hareketi + **eksi stok kontrolü**, cari bakiye, **fatura iptali** (tüm etkiler geri), tahsilat/ters kayıt kuralları
- [x] `counterparty-ledger.ts`: tarih sıralı ekstre, yürüyen bakiye, **vade yaşlandırma**
- [x] `treasury.ts`: kasa/banka döviz uyumu, **kasa eksiye düşmez**, tek kaynak/hedef virman
- [x] `reporting.ts`: KDV hariç TL karşılığı net satış/alış, iadeler düşülmüş, kronolojik aylık seri, dönem karşılaştırma, KDV özeti
- [x] `cheques.ts` + `cheque-rules.ts`: çek kaydı cariyi kapatır; müşteri çeki tahsil (kasa/banka) / ciro (tedarikçiye) / karşılıksız (alacak geri açılır), verilen çek bankadan ödeme / karşılıksız

**3A — MVP**
1. [x] **Firma & Ayarlar** — fatura serisi, eksi stok izni; faturalı firmada ana para birimi kilitli. *Kalan: logo yükleme (Faz 5'te sunucu depolaması ile)*
2. [x] **Cari Hesaplar** — kart düzenleme/pasifleştirme, otomatik kod, VKN/TCKN kontrolü, doğru ekstre (cariye yansıyan tutar), yaşlandırma, carinin dövizinde tahsilat
3. [x] **Stok & Hizmet** — kart düzenleme/pasifleştirme, tür geçiş kuralı, ondalık sayım, kritik stok
4. [x] **Fatura** — satır bazında KDV/iskonto/tevkifat, alınan faturada belge no, kesilen faturada seri, dövizli fatura + kur, iptal, kalan tutar; teklif ve irsaliye yolları aynı çekirdekte
5. [x] **Kasa, Banka, Çek** — virman ve hareketler hazine kurallarında; çek portföyünde durum rozetleri ve Tahsil Et / Ciro Et / Karşılıksız / Ödendi işlemleri
6. [x] **Giderler** — hazine kuralları, kategori sahipliği, hata yönetimi
7. [x] **Kontrol Paneli, Patron Paneli, Raporlar** — doğru KPI; tarih aralığı ve 1/3/6/12 ay dönem karşılaştırması gerçek veriden; Raporlar'da 12 aylık seri ve KDV özeti; kısayollar izne göre
8. [x] **Kullanıcılar & Roller** — Faz 2'de (davet, rol, izinli menü)

**Ekranda doğrulandı:** UI'dan tevkifatlı fatura kesildi (FTR2026000000001: 17.400 genel, 150 tevkifat, 17.250 ödenecek; stok 12→10, cari +17.250), cari ekstre/yaşlandırma, stok kartı kuralı, muhasebe ayarları, panel, patron paneli, KDV özeti, profil; çek kaydı → tahsil (banka 150.000→155.000) ve ciro.

**Faz 3'te kapatılanlar:** ölü `dbReady`/“Önizleme Modu” dalları temizlendi; teklif/sevkiyat/üretim/varlık `create` çağrılarında yabancı anahtarlar firma kapsamında doğrulanıyor; profil ekranı gerçek (ad, şifre, oturumlar); çek/senet akışı; KDV özeti.

**Kalan (sonraki fazlara devredildi)**
- Logo yükleme ve cari makbuz/mutabakat PDF'i → Faz 5 (sunucu depolaması)
- Patron paneli pptx dışa aktarımı, 3B modüllerinin ekran cilası

**3B — Yayın sonrası / plana bağlı (özellik bayrağıyla gizlenebilir)**
- Teklif → Sipariş → İrsaliye zinciri (çekirdeğe bağlandı; ekran iyileştirmesi bekliyor)
- e-Fatura/e-Arşiv/e-İrsaliye — gerçek entegrasyon bir **özel entegratör** sözleşmesi gerektirir; başlangıçta adaptör “test” modunda
- Personel & Bordro, Çalışma Takvimi, Şirket Varlıkları & Araçlar, Üretim (MRP)
- AI asistan serbest sorgu — PostgreSQL RLS sonrası

### FAZ 4 — Kalite ve güvenlik ✅ (2026-12-04)
- [x] **Testler:** 42 birim testi (Vitest); `test:smoke` (muhasebe çekirdeği, 23 kontrol, geri alınır); `test:isolation` (ORM koruması + AI sandbox kaçış denemeleri, 14 kontrol); `test:e2e` (Playwright: güvenlik başlıkları, oturumsuz erişim, kayıt → KVKK onayı → firma kurulumu → cari → denetim kaydı, API korumaları)
- [x] **CI:** `integration` işi gerçek PostgreSQL 18 üzerinde migration + seed + duman/izolasyon testleri + üretim derlemesiyle E2E
- [x] **HTTP başlıkları:** CSP, X-Frame-Options, nosniff, Referrer/Permissions-Policy, COOP; üretimde HSTS ve `upgrade-insecure-requests`
- [x] **Girdi ve hız sınırları:** API gövdesine boyut sınırı (413), dışa aktarma/e-posta/CSV şemalarında alan ve satır sınırları, süreç içi hız sınırı (429). CSV içe aktarma hepsi-ya-da-hiçbiri, satır numaralı hata
- [x] **AI serbest sorgu (RLS yerine daha sıkı model):** yetkisiz `onmuhasebe_ai_reader` rolü + SECURITY DEFINER fonksiyon, firmaya sabitlenmiş ve commit edilmeyen geçici görünümler. GUC tabanlı RLS seçilmedi: sorgu `set_config` ile firma kimliğini değiştirebilirdi. Maaş verisi yalnız `hr:manage` ile
- [x] **Denetim kaydı:** `/dashboard/audit` (filtre + sayfalama); oturum açma, şifre değişikliği/sıfırlama, KVKK talepleri dâhil
- [x] **KVKK:** Aydınlatma Metni ve Kullanım Koşulları, kayıtta ve davet kabulünde zorunlu onay (sürümüyle saklanır), Profilim → Kişisel Verilerim (döküm + silme talebi). Açık rıza istenmedi: hesap verisi sözleşmenin ifası (m.5/2-c) kapsamında
- [x] **Performans:** cari ekstresi istek üzerine yüklenir, panel toplamları veritabanında, liste sınırları, `(tenant_id, created_at)` indeksleri; ortak `dashboard/loading.tsx` iskeleti tüm alt rotaları kapsar

**Yayın öncesi açık kalanlar**
- ⚖️ Yasal metinler hukukçu tarafından gözden geçirilmeli; `LEGAL_ENTITY_NAME`, `LEGAL_ENTITY_ADDRESS`, `LEGAL_CONTACT_EMAIL` doldurulmalı; yurt dışı aktarım (barındırma Almanya, e-posta ve Gemini sağlayıcıları) için KVKK m.9 standart sözleşme süreci tamamlanmalı
- Fatura listesi en yeni 40 kayıtla sınırlı: arama ve sayfalamalı fatura arşivi ekranı gerekli
- Hız sınırı süreç içi: PM2 küme moduna geçilirse paylaşılan depoya taşınmalı

### FAZ 5 — VPS'e yayın ✅ kapalı ön yayın (2026-12-04)
**Sunucu:** Hostinger KVM 4 `srv2202924` (2.24.159.39, Ubuntu 26.04.1), **ortak**: santiyepro / ustaservis / opusemlak ile.
Kurulum ve işletim: `ops/vps/README.md`. PM2 yerine sunucunun mevcut düzeni (systemd) kullanıldı.
- [x] DNS: `@` A → 2.24.159.39 (TTL 300), `www` CNAME → kök
- [x] Ayrı kullanıcı `onmuhasebe`, ayrı PostgreSQL 18 kümesi (127.0.0.1:5440), roller migrator / runtime / ai_reader
- [x] Uygulamaya özel Node 26.13.1 (`/opt/onmuhasebe-node`, SHA-256 doğrulamalı), standalone paket, systemd `onmuhasebe@uretim` (127.0.0.1:3032)
- [x] Let's Encrypt (kök + www, otomatik yenileme), Nginx: HTTP→HTTPS, www→kök, statik önbellek, **korumalı ön yayın** (parola + IP izin listesi + noindex)
- [x] Yayın: `sudo onmuhasebe-yayin uretim` — paket → yedek → migration + seed → geçiş → sağlık, başarısızsa otomatik geri dönüş; `--geri`
- [x] Gece yedeği 04:15 (14 gece + 8 pazar) + geri yükleme denemesi (49 tablo eşleşti), 5 dk izleme, `/api/health`
- [x] İlk yayın a899b7a: 6 migration, AI sandbox yetkileri, sistem izinleri; komşu projelerin sağlığı değişmedi (200)

**Herkese açmadan önce (kullanıcı)**
- [x] E-posta: Mailgun EU (`mg.muhasebecim.pro` doğrulandı), SMTP + izleme e-postası tanımlı, deneme e-postası gönderildi
- [ ] `LEGAL_*` (+ isteğe bağlı `GEMINI_API_KEY`) `ayar.sh` ile, sonra `sudo onmuhasebe-yayin uretim`
- [x] DNS: kök SPF `include:mailgun.org`, DMARC `p=none`; Mailgun SPF/DKIM/MX/CNAME `mg` alt alan adında
- [ ] Yasal metinlerin hukuki incelemesi, ardından `kurulum-2-uygulama.sh muhasebecim.pro acik`
- [ ] Sunucu dışı yedek (komşu projelerdeki age + rclone + S3 düzeni) — açık risk

### FAZ 6 — Landing (tenant nihai hâle geldikten sonra) (≈3–4 gün)
Şablonun `(external)` yapısı ve görsel dili korunarak:
- [x] Landing iskeleti: hero, özellikler, modül kapsamı (aktif/yol haritası ayrımı), nasıl çalışır, güvenlik, hedef sektörler, SSS, kapanış çağrısı — metinler `_components/landing-content.ts` içinde tek kaynak
- [ ] Hero + ürün ekran görüntüleri (gerçek tenant ekranlarından; şablon görselleri kullanılmaz)
- [x] Özellikler (modül bazlı) ve "Nasıl çalışır" — müşteri yorumları alanı bilinçli olarak yok (doğrulanamayan içerik yayınlanmaz)
- [ ] **Fiyatlandırma** (Admin’deki planlardan beslenir) ve İletişim formu — SSS hazır
- [ ] Yasal sayfalar: KVKK, Gizlilik, Kullanım Koşulları, Çerez politikası + çerez onayı
- [x] SEO: `createPageMetadata`, `sitemap.ts`, `robots.txt`, `manifest.ts`, dinamik OG görseli, favicon/apple-icon, JSON-LD (Organization, WebSite, SoftwareApplication, FAQPage, ItemList, WebPage, BreadcrumbList) — ayrıntılar `docs/SEO.md`; ön yayında `SEO_BLOCK_INDEXING=true`
- [ ] “Ücretsiz dene” → kayıt → firma sihirbazı akışı

### FAZ 7 — Platform Admin (≈1 hafta)
- [ ] Şema: `User.platformRole` (SUPER_ADMIN/SUPPORT), `Plan`, `Subscription`, `Invoice(platform)`, `Announcement`
- [ ] `/admin` kabuğu — **tenant ile aynı sidebar/header/PageHeader** (tutarlılık)
- [ ] Tenant listesi: arama, durum (aktif/deneme/askıda), kullanıcı sayısı, kullanım; askıya alma/aktifleştirme
- [ ] Plan & abonelik yönetimi, deneme süresi, modül kısıtları (`hiddenModules` ile bağlantılı)
- [ ] Destek için **denetimli “tenant olarak görüntüle”** (audit log’a yazılır, salt okunur)
- [ ] Duyurular, sistem sağlığı, platform audit log görüntüleyici
- [ ] Ödeme entegrasyonu (iyzico / PayTR) — ayrı alt faz

---

## 3. Takvim (yaklaşık)

| Hafta | İş |
|---|---|
| 1 | Faz 0 + Faz 1 |
| 2 | Faz 2 + Faz 3A (Ayarlar, Cari, Stok) |
| 3 | Faz 3A (Fatura, Kasa/Banka/Çek, Gider) |
| 4 | Faz 3A (Panel/Raporlar, Kullanıcılar) + Faz 4 |
| 5 | Faz 5 (staging → production) — **Tenant canlıda** |
| 6 | Faz 6 Landing |
| 7–8 | Faz 7 Admin + ödeme |

---

## 4. Sizden gerekenler
1. `ai_studio_code.txt` dosyasının doğru konumu (veya içeriği) — Faz 3 kapsamı bununla netleşecek.
2. GitHub kullanıcı adı ve depo adı (özel depo önerilir).
3. VPS sağlayıcısı ve erişim (IP, SSH anahtarı), işletim sistemi.
4. Alan adı ve DNS yönetimine erişim.
5. E-posta gönderimi için SMTP veya Resend hesabı.
6. (Sonra) e-Fatura özel entegratörü ve ödeme sağlayıcısı tercihi.

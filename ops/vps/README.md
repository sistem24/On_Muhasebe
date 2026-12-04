# OnMuhasebe — ortak sunucu kurulum ve işletim (ops/vps)

Hedef: Hostinger KVM 4 `srv2202924.hstgr.cloud`, `2.24.159.39` (Ubuntu 26.04.1, **ortak sunucu**). Komşular: `santiyepro`
(3002/5434, hakedisyap.com), `ustaservis` (3012/5436, oto-servisim.com), `opusemlak` (3022/5438, emlak-yonetimi.com).
Bu projenin payı: kullanıcı `onmuhasebe`, uygulama `127.0.0.1:3032`, PostgreSQL kümesi `18/onmuhasebe` (`127.0.0.1:5440`),
ortam `/etc/onmuhasebe/uretim.env`, yedek `/var/backups/onmuhasebe/uretim` (gece 04:15), alan adı `muhasebecim.pro`.
Kit, komşu projelerin (`03-Emlak Yönetim/ops/vps`) düzeninin uyarlamasıdır. Sistem genelindeki bileşenlere (paketler, `nginx.conf`,
`00-varsayilan`, nftables, sshd, fail2ban) ve komşu projelere **dokunulmaz**. Docker / PM2 / Vercel yok: systemd + Nginx + PostgreSQL.

`yonetici` SSH erişimi bu bilgisayarda `~/.ssh/config` → `otoservisim-vps`. `yonetici`'nin genel sudo'su parolalıdır: root adımlarını
**kullanıcı** çalıştırır (hPanel → VPS → Tarayıcı terminali ya da `ssh -t otoservisim-vps` + `sudo`). Kurulumdan sonra `yonetici`
yalnız `onmuhasebe-{yayin,durum,yedek,izle}` betiklerini parolasız çalıştırabilir (asistan yayını bunlarla yapar).

| Dosya | Görev |
|---|---|
| `on-denetim.sh` | Yalnız okuyan anlık görüntü (bilgisayardan: `ssh otoservisim-vps bash -s < ops/vps/on-denetim.sh`) |
| `kurulum-1-temel.sh` | Kullanıcı, klasörler, GitHub deploy key, PG kümesi, roller + veritabanı (`db-roller.sql`), ortam dosyaları |
| `kurulum-2-uygulama.sh <alan> [korumali\|acik]` | Depo, Node, ortam eksikleri, erişim koruması, Nginx, systemd, betikler, sudoers, zamanlayıcılar |
| `yayin.sh` → `onmuhasebe-yayin uretim [--geri]` | Paket → yedek → migration + seed → geçiş → sağlık; başarısızsa eski sürüme otomatik dönüş |
| `durum.sh` → `onmuhasebe-durum uretim` | Salt okunur teşhis (servis, sürüm, sağlık, migration, ortam anahtarları dolu/boş, yedek, izleme) |
| `yedek.sh` → `onmuhasebe-yedek uretim [--geri-dene]` | Gece yedeği + doğrulama; geçici veritabanına geri yükleme denemesi |
| `izle.sh` → `onmuhasebe-izle uretim [--durum\|--dene]` | 5 dk'da bir denetim, değişiklikte e-posta |
| `sertifika.sh <alan> --le-kosullari-kabul` | Geçici HTTP sitesiyle Let's Encrypt sertifikası (kök + www) |
| `ayar.sh <ANAHTAR> [değer]` | Ortam dosyasına tek anahtar yazar; sırlar (SMTP_PASS vb.) gizli sorulur (root; sudoers'ta yok) |
| `node-kur.sh` | Uygulamaya özel Node (`.node-version`, SHA-256 doğrulamalı) → `/opt/onmuhasebe-node` |
| `paket.sh`, `migrate.sh`, `db-roller.sql` | Yayın ve kurulumun parçaları (doğrudan çalıştırılmaz) |

## Veritabanı rolleri

- `onmuhasebe_migrator` — veritabanı ve `public` şemasının sahibi; yalnız migration + seed (yayın sırasında).
- `onmuhasebe_runtime` — uygulamanın bağlandığı rol; tablolarda okuma/yazma (varsayılan yetkilerle), DDL yok.
- `onmuhasebe_ai_reader` — AI serbest sorgu sandbox'ının yetkisiz rolü (NOLOGIN). Süper kullanıcıyla açılır, migrator'a ADMIN ile verilir;
  sandbox fonksiyonunun çalışma rolüne yetkisi `migrate.sh` sonunda verilir. Hiçbir rol süper kullanıcı değil, RLS'i aşamaz.

## Kurulum sırası (kapalı ön yayın)

**0. Ön denetim** (asistan): `ssh otoservisim-vps bash -s < ops/vps/on-denetim.sh` — 3032 / 5440 boş, komşuların sağlığı 200.

**1. DNS** (yapıldı 04.12.2026: `@` A → `2.24.159.39`, `www` CNAME → kök; hPanel → Alan adları → muhasebecim.pro → DNS): `@` ve `www` için **A kaydı → `2.24.159.39`**
(varsa eski A / CNAME kayıtları kaldırılır). Yayılma birkaç dakika–birkaç saat; `nslookup muhasebecim.pro` ile denetlenir.

**2. Betiklerin kopyalanması** (asistan; depo özel, deploy key henüz yok):
`scp -r ops/vps otoservisim-vps:/tmp/onmuhasebe-kurulum`

**3. Temel kurulum** (kullanıcı, root):
```bash
sudo bash /tmp/onmuhasebe-kurulum/kurulum-1-temel.sh
```
Sonda yazılan açık anahtar: GitHub → `sistem24/On_Muhasebe` → Settings → Deploy keys → Add key (ad: `onmuhasebe-vps`,
**Allow write access kapalı**).

**4. Sertifika** (kullanıcı, root; DNS sunucuyu gösterdikten sonra; Let's Encrypt koşullarını kullanıcı kabul eder). Sunucunun
varsayılan sitesi tanımsız adlara 444 döndüğü için düz `certbot --nginx` başarısız olur; betik geçici bir HTTP sitesi açıp kapatır:
```bash
sudo bash /tmp/onmuhasebe-kurulum/sertifika.sh muhasebecim.pro --le-kosullari-kabul
```

**5. Uygulama kurulumu** (kullanıcı, root):
```bash
sudo bash /tmp/onmuhasebe-kurulum/kurulum-2-uygulama.sh muhasebecim.pro korumali
```
Sonraki çalıştırmalar depodaki kopyayla: `sudo bash /srv/onmuhasebe/uretim/repo/ops/vps/kurulum-2-uygulama.sh muhasebecim.pro`.

**6. Sırlar** (kullanıcı; asistan görmez) — `ayar.sh` ile, sırlar gizli sorulur:
`sudo bash /srv/onmuhasebe/uretim/repo/ops/vps/ayar.sh SMTP_PASS` (aynı biçimde `IZLEME_EPOSTA`, `LEGAL_*`, isteğe bağlı `GEMINI_API_KEY`).
E-posta: **Mailgun (EU)**, gönderim alan adı `mg.muhasebecim.pro` (SPF + DKIM `mta._domainkey.mg` + MX + `email.mg` CNAME doğrulandı),
SMTP `smtp.eu.mailgun.org:587`, kullanıcı `bildirim@mg.muhasebecim.pro`, gönderen `OnMuhasebe <bildirim@muhasebecim.pro>`.
Kök SPF `v=spf1 include:mailgun.org ~all`, DMARC `p=none` (DKIM hizalı gönderim birkaç hafta sorunsuzsa `quarantine`'e çekilir).
Parola değişince: Mailgun → Domain settings → SMTP Credentials → Reset Password → `ayar.sh SMTP_PASS` → `sudo onmuhasebe-izle uretim --dene`
→ `sudo onmuhasebe-yayin uretim` (uygulama ayarı açılışta okur). Üretimde e-posta doğrulaması zorunlu; SMTP olmadan yeni kayıt tamamlanamaz.

**7. İlk yayın ve denetimler** (asistan yapabilir — sınırlı sudo):
```bash
sudo onmuhasebe-yayin uretim && sudo onmuhasebe-durum uretim && sudo systemctl start onmuhasebe-yedek@uretim && sudo onmuhasebe-yedek uretim --geri-dene
```
`systemctl start` sudoers'ta yoksa ilk gece yedeğini zamanlayıcı alır; `sudo onmuhasebe-yedek uretim` doğrudan da çalışır.

**8. Sonrası denetim**: adım 0 tekrar; komşu satırları aynı, `onmuhasebe 200`, `https://muhasebecim.pro/api/health` → `{"status":"ok","db":"ok"}`.

**Herkese açma** (yasal metinler gözden geçirildikten ve SMTP çalıştıktan sonra):
`sudo bash /srv/onmuhasebe/uretim/repo/ops/vps/kurulum-2-uygulama.sh muhasebecim.pro acik` (HSTS 300 sn ile başlar, yeniden yayın
kendiliğinden). 14 gün sorunsuzsa ortam dosyasında `HSTS_MAX_AGE=31536000` yapılıp `sudo onmuhasebe-yayin uretim`.

## Günlük işletim

- Yeni sürüm: `main`'e push → `sudo onmuhasebe-yayin uretim` (CI yeşilken). Geri dönüş: `sudo onmuhasebe-yayin uretim --geri`.
- Teşhis: `sudo onmuhasebe-durum uretim`. Betik değişince `/usr/local/sbin` kopyaları güncellenmez → `kurulum-2` yeniden çalıştırılır.
- Ortam dosyası `ANAHTAR=değer` biçiminde kalmalı; `NEXT_PUBLIC_APP_URL` ve `HSTS_MAX_AGE` derlemede okunur (değişince yeniden yayın).
- Sunucu dışı yedek yok (açık risk): komşu projelerdeki `uzak-yedek` (age + rclone + S3) düzeni gerektiğinde uyarlanır.

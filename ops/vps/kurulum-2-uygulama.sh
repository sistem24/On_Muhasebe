#!/usr/bin/env bash
# OnMuhasebe — uygulama kurulumu. ROOT olarak; kurulum-1-temel.sh'tan, deploy key GitHub'a eklendikten ve sertifika alındıktan SONRA.
# Tekrar çalıştırılabilir: ortam dosyasındaki var olan değerlere, parolalara ve veritabanına dokunmaz (yalnız eksikleri tamamlar);
# Nginx / systemd / sudo / betik dosyalarını depodaki güncel hâliyle yeniden yazar (betik değişince bunu yeniden çalıştırın).
#   sudo bash kurulum-2-uygulama.sh <alan-adı> [korumali|acik]
# 2. değişken erişim korumasıdır (Nginx parola + IP izin listesi + noindex). Varsayılan KORUMALI (kapalı ön yayın). Seçim
# /etc/onmuhasebe/uretim.koruma'ya yazılır; değişken verilmeyen sonraki çalıştırmalar son seçimi korur. Herkese açmak: aynı komut + "acik"
# (HSTS_MAX_AGE=300 yazılır; değer derlemede okunduğu için — uygulama yayındaysa — yeniden yayın yapılır).
# Yapılanlar:
#   1. Depo (onmuhasebe) /srv/onmuhasebe/uretim/repo — git@github.com:sistem24/On_Muhasebe.git (deploy key, salt okunur).
#   2. Uygulamaya özel Node (node-kur.sh; .node-version).
#   3. Ortam dosyası eksikleri: PORT 3032, HOSTNAME, BETTER_AUTH_URL, NEXT_PUBLIC_APP_URL, SMTP / MAIL_FROM (kullanıcı/parola BOŞ —
#      kullanıcı kendisi girer), IZLEME_EPOSTA, LEGAL_*, GEMINI_API_KEY. Değerler ekrana yazılmaz.
#   4. Erişim koruması (seçime göre) + www → kök 301 (sertifika www'yi kapsıyorsa).
#   5. Nginx: vekil başlıkları + site (ortak sp_sorgusuz günlük biçimi kullanılır, yeniden TANIMLANMAZ).
#   6. systemd onmuhasebe@.service (ilk yayına kadar başlatılmaz).
#   7. /usr/local/sbin/onmuhasebe-{yayin,durum,yedek,izle} (root 755) + /etc/sudoers.d/onmuhasebe (yonetici yalnız bu dördü).
#   8. Zamanlayıcılar: gece yedeği 04:15, izleme 5 dk.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "root olarak çalıştırın (sudo)" >&2; exit 2; }
SELF_SHA="$(sha256sum < "$0" | cut -d' ' -f1)"   # depo güncellenmeden ÖNCEKİ içerik (yeniden başlatma denetimi)
cd /
DOMAIN="${1:-}"; KORUMA_ARG="${2:-}"
[[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$ ]] || { echo "alan adı geçersiz" >&2; exit 2; }
[[ "$KORUMA_ARG" =~ ^(|korumali|acik)$ ]] || { echo "2. değişken: korumali | acik" >&2; exit 2; }
ENV=uretim; USR=onmuhasebe; PORT=3032
REPO_URL="git@github.com:sistem24/On_Muhasebe.git"
BASE="/srv/$USR/$ENV"; REPO="$BASE/repo"; ENVF="/etc/$USR/$ENV.env"
[[ -f "$ENVF" && -f "/etc/$USR/$ENV-migrate.env" ]] || { echo "ortam dosyaları yok: önce kurulum-1-temel.sh" >&2; exit 2; }
val() { { grep -E "^$1=" "$ENVF" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
ensure() {   # anahtar yoksa ekler (var olan değere dokunmaz); değer ekrana yazılmaz
  if ! grep -qE "^$1=" "$ENVF"; then
    { cat "$ENVF"; printf '%s=%s\n' "$1" "$2"; } > "$ENVF.yeni"
    chown root:"$USR" "$ENVF.yeni"; chmod 640 "$ENVF.yeni"; mv "$ENVF.yeni" "$ENVF"
    echo "   eklendi: $1"
  fi
}
setkey() {   # anahtarı verilen değere ayarlar; boş değer anahtarı siler
  { grep -vE "^$1=" "$ENVF" || true; if [[ -n "$2" ]]; then printf '%s=%s\n' "$1" "$2"; fi; } > "$ENVF.yeni"
  chown root:"$USR" "$ENVF.yeni"; chmod 640 "$ENVF.yeni"; mv "$ENVF.yeni" "$ENVF"
}

echo "== 0) ön denetim (yalnız okuma)"
if [[ -n "$(ss -ltnH "( sport = :$PORT )")" ]] && ! systemctl is-active --quiet "$USR@$ENV"; then
  echo "port $PORT kullanımda ve sahibi $USR@$ENV değil" >&2; exit 3
fi
if ! nginx -T 2>/dev/null | grep -q "log_format sp_sorgusuz"; then
  echo "ortak Nginx günlük biçimi (sp_sorgusuz) tanımlı değil; ortak kurulum eksik — bu betik onu tanımlamaz" >&2; exit 3
fi
CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
[[ -r "$CERT" ]] || { echo "sertifika yok: $CERT — önce: sudo bash $(dirname "$0")/sertifika.sh $DOMAIN --le-kosullari-kabul" >&2; exit 3; }

echo "== 1) depo"
if [[ ! -d "$REPO/.git" ]]; then
  sudo -u "$USR" -H git clone --quiet "$REPO_URL" "$REPO" || { echo "Depo çekilemedi: deploy key GitHub'a eklendi mi? (salt okunur)" >&2; exit 3; }
fi
sudo -u "$USR" -H git -C "$REPO" fetch --quiet origin main
sudo -u "$USR" -H git -C "$REPO" reset --quiet --hard origin/main
echo "   $(sudo -u "$USR" -H git -C "$REPO" log --oneline -1)"
OPS="$REPO/ops/vps"
# Betik bir kopyadan çalıştırıldıysa ve depodaki sürümü farklıysa yeni sürümle bir kez baştan başlanır.
if [[ -z "${OM_KURULUM_YENIDEN:-}" ]] && [[ "$(sha256sum < "$OPS/kurulum-2-uygulama.sh" | cut -d' ' -f1)" != "$SELF_SHA" ]]; then
  echo "   kurulum betiği güncellendi; yeni sürümle yeniden başlatılıyor"
  OM_KURULUM_YENIDEN=1 exec bash "$OPS/kurulum-2-uygulama.sh" "$@"
fi

echo "== 2) Node"
bash "$OPS/node-kur.sh" | sed 's/^/   /'

echo "== 3) ortam dosyası (eksikler)"
ensure PORT "$PORT"
ensure HOSTNAME 127.0.0.1
ensure BETTER_AUTH_URL "https://$DOMAIN"
ensure NEXT_PUBLIC_APP_URL "https://$DOMAIN"
ensure MAIL_FROM "\"OnMuhasebe <bildirim@$DOMAIN>\""
ensure SMTP_HOST smtp.eu.mailgun.org
ensure SMTP_PORT 587
ensure SMTP_SECURE false
ensure SMTP_USER ""
ensure SMTP_PASS ""
ensure IZLEME_EPOSTA ""
ensure LEGAL_ENTITY_NAME ""
ensure LEGAL_ENTITY_ADDRESS ""
ensure LEGAL_CONTACT_EMAIL ""
ensure GEMINI_API_KEY ""
for k in BETTER_AUTH_URL NEXT_PUBLIC_APP_URL; do
  if [[ "$(val "$k")" != "https://$DOMAIN" ]]; then echo "   uyarı: $k ($(val "$k")) alan adıyla ($DOMAIN) aynı değil; elle denetleyin" >&2; fi
done

echo "== 4) erişim koruması"
KF="/etc/$USR/$ENV.koruma"
if [[ -n "$KORUMA_ARG" ]]; then KORUMA="$KORUMA_ARG"
elif [[ -f "$KF" ]]; then KORUMA="$(cat "$KF")"
else KORUMA=korumali; fi
[[ "$KORUMA" =~ ^(korumali|acik)$ ]] || KORUMA=korumali
printf '%s\n' "$KORUMA" > "$KF"; chmod 644 "$KF"
HT="/etc/nginx/$USR-$ENV.htpasswd"; PWF="/etc/$USR/$ENV-erisim.txt"; IZ="/etc/nginx/$USR-$ENV-izin.conf"
KORUMA_MARK="#"
if [[ "$KORUMA" == korumali ]]; then
  KORUMA_MARK=""
  if [[ ! -f "$HT" ]]; then
    PW="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)"
    printf '%s:%s\n' "$ENV" "$(printf '%s' "$PW" | openssl passwd -apr1 -stdin)" > "$HT"; chown root:www-data "$HT"; chmod 640 "$HT"
    printf 'OnMuhasebe %s erişimi (Nginx)\nkullanıcı: %s\nparola: %s\n' "$ENV" "$ENV" "$PW" > "$PWF"; chmod 600 "$PWF"; unset PW
    echo "   erişim parolası oluşturuldu: sudo cat $PWF"
  else
    echo "   erişim parolası var, dokunulmadı"
  fi
  if [[ ! -f "$IZ" ]]; then
    printf '# Parolasız erişebilecek IP adresleri. Ekleme: sudo nano %s ("allow 1.2.3.4;" satırı) && sudo systemctl reload nginx\n' "$IZ" > "$IZ"
    chmod 644 "$IZ"; echo "   izin listesi oluşturuldu (boş): $IZ"
  fi
  echo "   KORUMALI (parola + IP izin listesi + noindex)"
else
  echo "   AÇIK (herkese açık)"
fi
# HSTS uygulamadan (derlemede okunur): yalnız açıkken; ilk açılışta 300 sn. 14 gün sorunsuzsa elle 31536000 yazılıp yeniden yayınlanır.
HSTS_DEGISTI=""
if [[ "$KORUMA" == acik ]]; then
  if [[ -z "$(val HSTS_MAX_AGE)" ]]; then setkey HSTS_MAX_AGE 300; HSTS_DEGISTI=1; fi
elif [[ -n "$(val HSTS_MAX_AGE)" ]]; then setkey HSTS_MAX_AGE ""; HSTS_DEGISTI=1; fi
echo "   HSTS: $([[ -n "$(val HSTS_MAX_AGE)" ]] && echo "max-age=$(val HSTS_MAX_AGE)" || echo yok)$([[ -n "$HSTS_DEGISTI" ]] && echo ' (değişti)')"
WWW_MARK="#"
if openssl x509 -noout -ext subjectAltName -in "$CERT" 2>/dev/null | grep -q "DNS:www.$DOMAIN"; then
  WWW_MARK=""; echo "   www.$DOMAIN → $DOMAIN yönlendirmesi eklenecek"
fi

echo "== 5) Nginx"
install -m 644 "$OPS/nginx-proxy.conf" "/etc/nginx/$USR-proxy.conf"
SITE="/etc/nginx/sites-available/$DOMAIN"
if [[ -f "$SITE" && ! -f "$SITE.ilk" ]]; then cp -a "$SITE" "$SITE.ilk"; fi
OLD_SITE="$(mktemp)"; if [[ -f "$SITE" ]]; then cp -a "$SITE" "$OLD_SITE"; fi
sed -e "s#__DOMAIN__#$DOMAIN#g" -e "s#__PORT__#$PORT#g" -e "s#__ENV__#$ENV#g" -e "s#__USR__#$USR#g" \
    -e "s|^__KORUMA__|$KORUMA_MARK|" -e "s|^__WWW__|$WWW_MARK|" "$OPS/nginx-site.conf.tmpl" > "$SITE.yeni"
mv "$SITE.yeni" "$SITE"; ln -sfn "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
if nginx -t 2>/dev/null; then
  systemctl reload nginx; echo "   site yazıldı, nginx yeniden yüklendi"; rm -f "$OLD_SITE"
else
  nginx -t || true
  if [[ -s "$OLD_SITE" ]]; then cp -a "$OLD_SITE" "$SITE"; else rm -f "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"; fi
  rm -f "$OLD_SITE"; echo "Nginx ayarı geçersiz; önceki durum geri kondu (ortak sitelere dokunulmadı)" >&2; exit 4
fi

echo "== 6) systemd"
PGVER="$(find /usr/lib/postgresql -mindepth 1 -maxdepth 1 -printf '%f\n' | sort -V | tail -1)"
for unit in "$USR@.service" "$USR-yedek@.service" "$USR-yedek@.timer" "$USR-izle@.service" "$USR-izle@.timer"; do
  sed -e "s#__PGVER__#$PGVER#g" "$OPS/systemd/$unit" > "/etc/systemd/system/$unit"; chmod 644 "/etc/systemd/system/$unit"
done
systemctl daemon-reload
systemctl enable "$USR@$ENV" >/dev/null 2>&1
echo "   $USR@$ENV etkin (ilk yayında başlar)"

echo "== 7) yönetim betikleri ve sınırlı sudo"
for s in yayin durum yedek izle; do install -m 755 -o root -g root "$OPS/$s.sh" "/usr/local/sbin/$USR-$s"; done
SUD="$(mktemp)"
printf '# OnMuhasebe: yonetici yalnız bu dört root betiğini parolasız çalıştırabilir (betikler root:root 755).\nyonetici ALL=(root) NOPASSWD: /usr/local/sbin/%s-yayin, /usr/local/sbin/%s-durum, /usr/local/sbin/%s-yedek, /usr/local/sbin/%s-izle\n' \
  "$USR" "$USR" "$USR" "$USR" > "$SUD"
if visudo -cf "$SUD" >/dev/null; then install -m 440 -o root -g root "$SUD" "/etc/sudoers.d/$USR"; echo "   /etc/sudoers.d/$USR kuruldu"
else echo "sudoers dosyası geçersiz; kurulmadı" >&2; fi
rm -f "$SUD"

echo "== 8) zamanlayıcılar"
systemctl enable --now "$USR-yedek@$ENV.timer" >/dev/null 2>&1
systemctl enable --now "$USR-izle@$ENV.timer" >/dev/null 2>&1
echo "   gece yedeği: sonraki $(systemctl show "$USR-yedek@$ENV.timer" -p NextElapseUSecRealtime --value 2>/dev/null || echo '?')"
if [[ -z "$(val IZLEME_EPOSTA)" ]]; then echo "   izleme 5 dk; UYARI ALICISI YOK — IZLEME_EPOSTA'yı ortam dosyasına girin"; else echo "   izleme 5 dk; alıcı tanımlı"; fi

if [[ -n "$HSTS_DEGISTI" && -e "$BASE/current" ]]; then
  echo "== 9) HSTS değişti → yeniden yayın (başlıklar derlemede üretilir)"
  "/usr/local/sbin/$USR-yayin" "$ENV"
fi
echo
echo "SONRAKİ ADIMLAR:"
echo "  1) SMTP, izleme ve yasal bilgiler:  sudo nano $ENVF"
echo "     (SMTP_USER, SMTP_PASS, MAIL_FROM, IZLEME_EPOSTA, LEGAL_ENTITY_NAME, LEGAL_ENTITY_ADDRESS, LEGAL_CONTACT_EMAIL)"
echo "  2) İlk yayın:                       sudo $USR-yayin $ENV"
if [[ "$KORUMA" == korumali ]]; then echo "  3) Erişim parolası:                 sudo cat $PWF   (izin listesindeki IP'ler parolasız)"; fi
exit 0

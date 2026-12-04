#!/usr/bin/env bash
# OnMuhasebe sunucu içi izleme — /usr/local/sbin/onmuhasebe-izle (root:root 755); onmuhasebe-izle@<ortam>.timer 5 dk'da bir.
# Kullanım:  sudo onmuhasebe-izle uretim            → denetle; sorun listesi değiştiyse e-posta, sorun sürüyorsa 24 saatte bir hatırlatma
#            sudo onmuhasebe-izle uretim --durum    → yalnız denetle ve yaz (e-posta yok, durum dosyasına dokunmaz)
#            sudo onmuhasebe-izle uretim --dene     → alıcıya deneme e-postası gönder
# Denetimler: servis etkin · /api/health 200 + db ok · disk (boş < %15 ya da < 5 GB) · son doğrulanmış gece yedeği ≤ 26 saat ve yedek
#             servisi başarısız değil · TLS sertifikası ≥ 14 gün.
# E-posta: uygulamanın SMTP bilgileri (SMTP_HOST/PORT/USER/PASS, MAIL_FROM) ile curl (STARTTLS zorunlu); alıcı IZLEME_EPOSTA.
# Kullanıcı/parola komut satırına yazılmaz (curl ayarı standart girdiden). Alıcı yoksa yalnız günlüğe (journal) yazılır.
set -euo pipefail
trap 'echo "izle: beklenmeyen hata, satır $LINENO" >&2' ERR
[[ $EUID -eq 0 ]] || { echo "root olarak (sudo) çalıştırın" >&2; exit 2; }
ENV="${1:-}"; MODE="${2:-izle}"
[[ "$ENV" == uretim ]] || { echo "ortam: uretim" >&2; exit 2; }
[[ "$MODE" =~ ^(izle|--durum|--dene)$ ]] || { echo "kip: (boş) | --durum | --dene" >&2; exit 2; }
cd /
umask 077
USR=onmuhasebe; ENVF="/etc/$USR/$ENV.env"; [[ -r "$ENVF" ]] || { echo "ortam dosyası yok: $ENVF" >&2; exit 2; }
val() { { grep -E "^$1=" "$ENVF" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
PORT="$(val PORT)"; ORIGIN="$(val BETTER_AUTH_URL)"; ALICI="$(val IZLEME_EPOSTA)"
DOMAIN="${ORIGIN#https://}"; DOMAIN="${DOMAIN%%/*}"
STATE_DIR="/var/lib/$USR-izle"; mkdir -p "$STATE_DIR"; chmod 700 "$STATE_DIR"
STATE="$STATE_DIR/$ENV.durum"; SENT="$STATE_DIR/$ENV.son-eposta"
exec 9>"/run/lock/$USR-izle-$ENV.lock"
flock -n 9 || exit 0

eposta() {   # $1 konu, standart girdi gövde
  local konu="$1" govde from msg rc
  govde="$(cat)"
  if [[ -z "$ALICI" ]]; then echo "IZLEME_EPOSTA tanımlı değil; e-posta gönderilmedi: $konu" >&2; return 1; fi
  from="$({ val MAIL_FROM | grep -oE '[^<> ]+@[^<> ]+' || true; } | head -1)"
  [[ -n "$from" ]] || { echo "MAIL_FROM'da adres yok" >&2; return 1; }
  msg="$(mktemp)"
  {
    printf 'From: OnMuhasebe izleme <%s>\r\nTo: <%s>\r\n' "$from" "$ALICI"
    printf 'Subject: =?UTF-8?B?%s?=\r\n' "$(printf '%s' "$konu" | base64 -w0)"
    printf 'Date: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n' "$(LC_ALL=C date -R)"
    printf '%s\n' "$govde" | sed 's/$/\r/'
  } > "$msg"
  rc=0
  # ayar.sh tırnaklı yazdığı değerde " karakterini \" olarak saklar: önce geri çevrilir. curl ayar dosyasında tırnak içi
  # değerde \ ve " kaçışlanmalıdır (parolada bulunabilir).
  local cu cpw
  kacis() { sed -e 's/\\"/"/g' -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }
  cu="$(val SMTP_USER | kacis)"; cpw="$(val SMTP_PASS | kacis)"
  printf 'user = "%s:%s"\n' "$cu" "$cpw" |
    curl -sS --max-time 30 --ssl-reqd "smtp://$(val SMTP_HOST):$(val SMTP_PORT)" -K - \
         --mail-from "$from" --mail-rcpt "$ALICI" --upload-file "$msg" || rc=$?
  rm -f "$msg"; return "$rc"
}

if [[ "$MODE" == --dene ]]; then
  if printf 'Bu, OnMuhasebe %s ortamının izleme e-postası denemesidir.\nSunucu: %s\nZaman: %s\n' "$ENV" "$(hostname)" "$(date '+%d.%m.%Y %H:%M:%S')" |
       eposta "OnMuhasebe $ENV: izleme deneme e-postası"; then echo "deneme e-postası gönderildi"; else echo "gönderilemedi (535 = kimlik bilgisi)" >&2; exit 1; fi
  exit 0
fi

P=()
systemctl is-active --quiet "$USR@$ENV" || P+=("servis çalışmıyor: $USR@$ENV")
h="$(curl -s -m 10 -w '\n%{http_code}' "http://127.0.0.1:${PORT:-0}/api/health" || true)"
if [[ "$(tail -n1 <<<"$h")" != 200 ]] || ! grep -q '"db":"ok"' <<<"$h"; then P+=("sağlık ucu başarısız (HTTP $(tail -n1 <<<"$h"))"); fi
read -r _size avail pct < <(df -Pk / | awk 'NR==2{print $2, $4, 100-$5}')
if (( pct < 15 || avail < 5*1024*1024 )); then P+=("disk dolmak üzere: boş %$pct ($((avail/1024/1024)) GB)"); fi
G="/var/backups/$USR/$ENV/gece"; SON=""
for d in $(find "$G" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r); do if [[ -f "$d/TAMAM" ]]; then SON="$d"; break; fi; done
if [[ -z "$SON" ]]; then P+=("doğrulanmış gece yedeği yok")
else
  yas=$(( ( $(date +%s) - $(stat -c %Y "$SON/TAMAM") ) / 3600 ))
  if (( yas > 26 )); then P+=("son gece yedeği eski: $(basename "$SON")"); fi
fi
if [[ "$(systemctl show "$USR-yedek@$ENV.service" -p Result --value 2>/dev/null || true)" == failed ]]; then P+=("gece yedeği servisi başarısız (journalctl -u $USR-yedek@$ENV)"); fi
CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
if [[ -n "$DOMAIN" && -r "$CERT" ]]; then
  gun=$(( ( $(date -d "$(openssl x509 -enddate -noout -in "$CERT" | cut -d= -f2)" +%s) - $(date +%s) ) / 86400 ))
  if (( gun < 14 )); then P+=("TLS sertifikası $gun gün içinde doluyor: $DOMAIN"); fi
else P+=("TLS sertifikası okunamadı: ${DOMAIN:-BETTER_AUTH_URL yok}"); fi

NOW="$(printf '%s\n' "${P[@]+"${P[@]}"}" | sed '/^$/d' | sort)"
if [[ "$MODE" == --durum ]]; then
  if [[ -z "$NOW" ]]; then echo "sorun yok"; else echo "$NOW"; fi
  echo "(alıcı: ${ALICI:-TANIMLI DEĞİL}; son yedek: ${SON:+$(basename "$SON")})"
  exit 0
fi

OLD="$(cat "$STATE" 2>/dev/null || true)"
son_eposta=$(stat -c %Y "$SENT" 2>/dev/null || echo 0)
gonder=""
if [[ "$NOW" != "$OLD" ]]; then gonder=degisti
elif [[ -n "$NOW" ]] && (( $(date +%s) - son_eposta > 86400 )); then gonder=hatirlatma; fi
if [[ -n "$NOW" ]]; then echo "SORUN: $(tr '\n' ';' <<<"$NOW")" >&2; fi
if [[ -n "$gonder" ]]; then
  if [[ -z "$NOW" ]]; then konu="OnMuhasebe $ENV: sorunlar giderildi"; govde="Önceki sorunlar artık görülmüyor:
$OLD"
  elif [[ "$gonder" == hatirlatma ]]; then konu="OnMuhasebe $ENV: sorun sürüyor"; govde="$NOW"
  else konu="OnMuhasebe $ENV: SORUN"; govde="$NOW"; fi
  govde="$govde

Sunucu: $(hostname) · $(date '+%d.%m.%Y %H:%M')
Durum: sudo $USR-durum $ENV"
  if [[ -n "$NOW" || -n "$OLD" ]]; then
    if printf '%s\n' "$govde" | eposta "$konu"; then touch "$SENT"; else echo "uyarı e-postası gönderilemedi" >&2; fi
  fi
fi
printf '%s' "$NOW" > "$STATE"
exit 0

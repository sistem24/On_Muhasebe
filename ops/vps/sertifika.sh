#!/usr/bin/env bash
# OnMuhasebe TLS sertifikası. ROOT olarak; DNS kök + www bu sunucuyu gösterdikten SONRA, kurulum-2'den ÖNCE.
#   sudo bash sertifika.sh muhasebecim.pro --le-kosullari-kabul
# Let's Encrypt abonelik koşullarının kabulü kullanıcı onayıyla verilir: bayrak olmadan çalışmaz.
# Sunucunun varsayılan sitesi (00-varsayilan) tanımsız adlara 444 döner; bu yüzden:
#   (1) kök ve www'nin bu sunucuya çözüldüğü denetlenir; (2) sertifika yoksa alan adı için geçici HTTP sitesi (yalnız 80) yazılır;
#   (3) certbot certonly --nginx (kök + www; e-postasız, yönlendirme yok — site dosyasına certbot dokunmaz); (4) geçici site kaldırılır.
# Son site kurulum-2 ile yazılır. Yenileme certbot'un sistem zamanlayıcısıyla otomatik.
set -euo pipefail
trap 'echo "sertifika: satır $LINENO başarısız" >&2' ERR
[[ $EUID -eq 0 ]] || { echo "root olarak çalıştırın (sudo)" >&2; exit 2; }
DOMAIN="${1:-}"; KABUL="${2:-}"
[[ "$DOMAIN" =~ ^[a-z0-9-]+\.[a-z]{2,}$ ]] || { echo "kök alan adı verin (ör. muhasebecim.pro)" >&2; exit 2; }
[[ "$KABUL" == --le-kosullari-kabul ]] || { echo "Let's Encrypt koşullarının kabulü için --le-kosullari-kabul (kullanıcı onayıyla)" >&2; exit 2; }
cd /
CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
if [[ -r "$CERT" ]]; then echo "sertifika zaten var: $CERT ($(openssl x509 -enddate -noout -in "$CERT"))"; exit 0; fi

echo "== 1) DNS"
IPS=" $(hostname -I) "
for h in "$DOMAIN" "www.$DOMAIN"; do
  got="$(getent ahostsv4 "$h" | awk '{print $1}' | sort -u | tr '\n' ' ' || true)"
  echo "   $h → ${got:-çözülmüyor}"
  ok=""
  for a in $got; do if [[ "$IPS" == *" $a "* ]]; then ok=1; fi; done
  [[ -n "$ok" ]] || { echo "$h bu sunucuyu göstermiyor; DNS yayılmasını bekleyin" >&2; exit 3; }
done

echo "== 2) geçici HTTP sitesi"
TMP="/etc/nginx/sites-enabled/zz-$DOMAIN-sertifika"
if [[ -e "/etc/nginx/sites-enabled/$DOMAIN" ]]; then echo "   site zaten etkin (geçici site yazılmadı)"
else
  printf 'server {\n    listen 80;\n    listen [::]:80;\n    server_name %s www.%s;\n    access_log off;\n    location / { return 200 "OnMuhasebe kurulum\\n"; }\n}\n' "$DOMAIN" "$DOMAIN" > "$TMP"
fi
temizle() { rm -f "$TMP"; if nginx -t 2>/dev/null; then systemctl reload nginx; fi; }
trap 'temizle' EXIT
if ! nginx -t 2>/dev/null; then nginx -t || true; echo "nginx ayarı geçersiz" >&2; exit 4; fi
systemctl reload nginx

echo "== 3) certbot"
certbot certonly --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email
openssl x509 -noout -subject -enddate -ext subjectAltName -in "$CERT" | sed 's/^/   /'
echo "== 4) geçici site kaldırılıyor; sıradaki: kurulum-2-uygulama.sh"

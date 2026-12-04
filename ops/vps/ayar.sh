#!/usr/bin/env bash
# OnMuhasebe ortam ayarı — ortam dosyasında tek bir anahtarı güvenle yazar. ROOT olarak (sudoers'a EKLENMEZ).
#   sudo bash ayar.sh SMTP_USER t1234.kullanici     → değer komut satırından (sır OLMAYAN anahtarlar)
#   sudo bash ayar.sh SMTP_PASS                      → değer gizli sorulur (ekrana, geçmişe, süreç listesine düşmez)
# Yalnız izinli anahtarlar yazılır; dosyanın sahibi / izni korunur; değer gösterilmez. Değişiklik bir sonraki yayında / yeniden
# başlatmada etkin olur (NEXT_PUBLIC_* ve HSTS_MAX_AGE derlemede okunur → yayın gerekir).
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "root olarak çalıştırın (sudo)" >&2; exit 2; }
ENVF=/etc/onmuhasebe/uretim.env
KEY="${1:-}"; [[ $# -ge 2 ]] && VAL="$2" || VAL=""
case "$KEY" in
  SMTP_USER|SMTP_HOST|SMTP_PORT|SMTP_SECURE|MAIL_FROM|IZLEME_EPOSTA|LEGAL_ENTITY_NAME|LEGAL_ENTITY_ADDRESS|LEGAL_CONTACT_EMAIL) GIZLI="" ;;
  SMTP_PASS|RESEND_API_KEY|GEMINI_API_KEY) GIZLI=1 ;;
  *) echo "izinli anahtarlar: SMTP_USER SMTP_PASS SMTP_HOST SMTP_PORT SMTP_SECURE MAIL_FROM IZLEME_EPOSTA LEGAL_ENTITY_NAME LEGAL_ENTITY_ADDRESS LEGAL_CONTACT_EMAIL RESEND_API_KEY GEMINI_API_KEY" >&2; exit 2 ;;
esac
if [[ $# -lt 2 ]]; then
  if [[ -n "$GIZLI" ]]; then read -rsp "$KEY (görünmez): " VAL; echo
  else read -rp "$KEY: " VAL; fi
elif [[ -n "$GIZLI" ]]; then
  echo "$KEY sırdır: komut satırında verilmez, değer gizli sorulur (sudo bash ayar.sh $KEY)" >&2; exit 2
fi
[[ "$VAL" != *$'\n'* && "$VAL" != *$'\r'* ]] || { echo "değer satır sonu içeremez" >&2; exit 2; }
if LC_ALL=C grep -q '[[:cntrl:]]' <<<"$VAL"; then echo "değer denetim karakteri içeremez" >&2; exit 2; fi
# Boşluk / özel karakter içeren değer tırnaklanır (systemd EnvironmentFile ve kabuk ikisi de okur).
if [[ "$VAL" =~ ^[A-Za-z0-9._@:/+=-]*$ ]]; then LINE="$KEY=$VAL"; else LINE="$KEY=\"${VAL//\"/\\\"}\""; fi
{ grep -vE "^$KEY=" "$ENVF" || true; printf '%s\n' "$LINE"; } > "$ENVF.yeni"
cat "$ENVF.yeni" > "$ENVF"; rm -f "$ENVF.yeni"   # sahibi ve izni korunur
unset VAL LINE
echo "$KEY yazıldı ($([[ -n "$GIZLI" ]] && echo 'değer gizli' || echo 'değer kaydedildi'))."

#!/usr/bin/env bash
# OnMuhasebe durum betiği — /usr/local/sbin/onmuhasebe-durum (root:root 755; parolasız sudo). Salt okunur: hiçbir şeyi değiştirmez.
# Kullanım: sudo onmuhasebe-durum uretim
set -uo pipefail
[[ $EUID -eq 0 ]] || { echo "root olarak (sudo) çalıştırın" >&2; exit 2; }
ENV="${1:-}"; [[ "$ENV" == uretim ]] || { echo "ortam: uretim" >&2; exit 2; }
cd /
USR=onmuhasebe; ENVF="/etc/$USR/$ENV.env"; MIGF="/etc/$USR/$ENV-migrate.env"; BASE="/srv/$USR/$ENV"
val() { { grep -E "^$1=" "$ENVF" 2>/dev/null || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
PORT="$(val PORT)"
echo "== servis";    systemctl is-active "$USR@$ENV"; systemctl show "$USR@$ENV" -p ActiveEnterTimestamp -p NRestarts | sed 's/^/   /'
echo "== sürüm";     readlink -f "$BASE/current" 2>/dev/null || echo "   (yok)"; sed 's/^/   /' "$BASE/current/release.env" 2>/dev/null
echo "== sürümler";  find "$BASE/releases" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '   %f\n' 2>/dev/null | sort
echo "== sağlık";    curl -s -m 5 "http://127.0.0.1:${PORT:-0}/api/health"; echo
echo "== migration"
if [[ -r "$MIGF" && -f "$BASE/repo/ops/vps/migrate.sh" ]]; then
  sudo -u "$USR" -H bash -c "set -a; . '$MIGF'; set +a; bash '$BASE/repo/ops/vps/migrate.sh' --status" 2>&1 | head -3 | sed 's/^/   /'
fi
echo "== ortam dosyası (yalnız anahtar adları; dolu/boş)"
awk -F= '/^[A-Z_]+=/{k=$1; v=substr($0, length(k)+2); gsub(/^"|"$/, "", v); printf "   %s = %s\n", k, (length(v) ? "dolu" : "BOŞ")}' "$ENVF" 2>/dev/null
echo "== erişim";    sed 's/^/   koruma: /' "/etc/$USR/$ENV.koruma" 2>/dev/null
echo "== disk";      df -h / 2>/dev/null | tail -n +2 | sed 's/^/   /'
echo "== son yayın yedekleri"; find "/var/backups/$USR/$ENV" -maxdepth 1 -name 'yayin-*.dump' -printf '%T@ %f\n' 2>/dev/null | sort -rn | head -3 | cut -d' ' -f2 | sed 's/^/   /'
echo "== gece yedeği"
G="/var/backups/$USR/$ENV/gece"; SON=""
for d in $(find "$G" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r); do if [[ -f "$d/TAMAM" ]]; then SON="$d"; break; fi; done
if [[ -n "$SON" ]]; then echo "   son: $(basename "$SON") ($(du -sh "$SON" | cut -f1))"; else echo "   doğrulanmış gece yedeği YOK"; fi
echo "   zamanlayıcı: $(systemctl is-active "$USR-yedek@$ENV.timer" 2>/dev/null) · sonraki $(systemctl show "$USR-yedek@$ENV.timer" -p NextElapseUSecRealtime --value 2>/dev/null) · son sonuç $(systemctl show "$USR-yedek@$ENV.service" -p Result --value 2>/dev/null)"
echo "== izleme"; "/usr/local/sbin/$USR-izle" "$ENV" --durum 2>/dev/null | sed 's/^/   /' || echo "   (izleme betiği kurulu değil)"
echo "== son uyarılar (servis)"; journalctl -u "$USR@$ENV" -p warning -n 8 --no-pager 2>/dev/null | cut -c1-240 | sed 's/^/   /'
echo "== Nginx (son 5 hata)"; tail -n 5 "/var/log/nginx/$(val BETTER_AUTH_URL | sed 's#^https://##').error.log" 2>/dev/null | cut -c1-240 | sed 's/^/   /' || true

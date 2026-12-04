#!/usr/bin/env bash
# OnMuhasebe — kurulum öncesi / sonrası YALNIZ OKUYAN denetim. Sunucuda hiçbir şeyi değiştirmez; sudo gerekmez.
# Bilgisayardan (proje kökünde) çalıştırılır:
#   ssh otoservisim-vps bash -s < ops/vps/on-denetim.sh
# Kurulumdan sonra tekrar çalıştırılır; komşu projelerin satırları (servis, sağlık, küme, site) aynı kalmalı.
set -uo pipefail
export LC_ALL=C
bolum() { printf '\n== %s\n' "$1"; }
saglik() { local c; c="$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://127.0.0.1:$2/api/health" || true)"; printf '%s %s\n' "$1" "$([[ "$c" == 000 || -z "$c" ]] && echo yok || echo "$c")"; }

bolum "sunucu"
echo "ad: $(hostname)  işletim: $(. /etc/os-release && echo "$PRETTY_NAME")  vCPU: $(nproc)"
echo "disk /: $(df -h / | awk 'NR==2{print $3" / "$2" ("$5")"}')  bellek: $(free -m | awk 'NR==2{print $3" MB kullanılan / "$2" MB"}')"

bolum "bu projenin payı"
for p in 3032 5440; do
  if [[ -n "$(ss -ltnH "( sport = :$p )")" ]]; then echo "port $p: DOLU"; else echo "port $p: boş"; fi
done
id onmuhasebe >/dev/null 2>&1 && echo "kullanıcı onmuhasebe: var" || echo "kullanıcı onmuhasebe: yok"
for d in /srv/onmuhasebe /etc/onmuhasebe /var/lib/onmuhasebe /var/backups/onmuhasebe /opt/onmuhasebe-node; do [[ -e "$d" ]] && echo "$d: var" || echo "$d: yok"; done
for f in /etc/nginx/sites-enabled/muhasebecim.pro /etc/letsencrypt/live/muhasebecim.pro/fullchain.pem /etc/sudoers.d/onmuhasebe /usr/local/sbin/onmuhasebe-yayin; do
  [[ -e "$f" ]] && echo "$f: var" || echo "$f: yok"
done

bolum "PostgreSQL kümeleri"
pg_lsclusters --no-header 2>/dev/null | awk '{print $1"/"$2, $3, $4}'

bolum "proje servisleri ve zamanlayıcılar"
systemctl list-units --type=service --all --no-legend 'santiyepro*' 'ustaservis*' 'opusemlak*' 'onmuhasebe*' 2>/dev/null | awk '{print $1, $3, $4}'
systemctl list-timers --all --no-legend 'onmuhasebe*' 2>/dev/null | awk '{print $(NF-1)}' | sort

bolum "Nginx siteleri"
ls /etc/nginx/sites-enabled

bolum "sağlık uçları (sunucu içi)"
saglik santiyepro 3002
saglik ustaservis 3012
saglik opusemlak 3022
saglik onmuhasebe 3032

bolum "alan adı"
getent hosts muhasebecim.pro || echo "çözülemedi"

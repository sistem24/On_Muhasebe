#!/usr/bin/env bash
# OnMuhasebe yayın betiği — /usr/local/sbin/onmuhasebe-yayin (root:root 755; yonetici bunu ve diğer betikleri parolasız sudo ile
# çalıştırabilir: /etc/sudoers.d/onmuhasebe). Kullanım:  sudo onmuhasebe-yayin uretim   |   sudo onmuhasebe-yayin uretim --geri
# Adımlar (yayın):
#   1. Depo (onmuhasebe kullanıcısı): origin/main'e çekilir (yerel değişiklik yok sayılır).
#   2. Paket (onmuhasebe): ops/vps/paket.sh — npm ci, prisma generate, next build → releases/<tarih>-<sha>.
#   3. Yedek: pg_dump (postgres) → /var/backups/onmuhasebe/<ortam>/yayin-<tarih>.dump (root 600).
#   4. Migration + seed (onmuhasebe, onmuhasebe_migrator): ops/vps/migrate.sh. Yalnız ekleyici; geri alınmaz.
#   5. current → yeni sürüm (atomik), servis yeniden başlar; /api/health 60 sn içinde 200 değilse ESKİ sürüme dönülür, çıkış 1.
#   6. Son 5 sürüm ve 14 günlük yayın yedekleri tutulur.
# --geri: current bir önceki sürüme döner (veritabanına dokunmaz).
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "root olarak (sudo) çalıştırın" >&2; exit 2; }
ENV="${1:-}"; MODE="${2:-yayin}"
[[ "$ENV" == uretim ]] || { echo "ortam: uretim" >&2; exit 2; }
[[ "$MODE" =~ ^(yayin|--geri)$ ]] || { echo "kip: (boş) | --geri" >&2; exit 2; }
cd /
USR=onmuhasebe
BASE="/srv/$USR/$ENV"; REPO="$BASE/repo"; RELS="$BASE/releases"; CUR="$BASE/current"
ENVF="/etc/$USR/$ENV.env"; MIGF="/etc/$USR/$ENV-migrate.env"; BK="/var/backups/$USR/$ENV"
[[ -r "$ENVF" && -r "$MIGF" ]] || { echo "ortam dosyaları yok: $ENVF / $MIGF" >&2; exit 2; }
val() { { grep -E "^$1=" "$ENVF" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
PORT="$(val PORT)"; PGPORT="$(val OM_PGPORT)"; DB="$(val OM_PGDATABASE)"
[[ "$PORT" =~ ^[0-9]+$ && "$PGPORT" =~ ^[0-9]+$ && "$DB" =~ ^[a-z_]+$ ]] || { echo "PORT / OM_PGPORT / OM_PGDATABASE ortam dosyasında eksik" >&2; exit 2; }
exec 9>"/run/lock/$USR-yayin-$ENV.lock"
flock -n 9 || { echo "başka bir yayın sürüyor" >&2; exit 4; }
log() { echo "[$(date +%H:%M:%S)] $*"; }

health() {
  local _
  for _ in $(seq 1 30); do
    if [[ "$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://127.0.0.1:$PORT/api/health" || true)" == 200 ]]; then return 0; fi
    sleep 2
  done
  return 1
}
switch_to() { ln -sfn "$1" "$CUR.yeni" && mv -Tf "$CUR.yeni" "$CUR"; chown -h "$USR:$USR" "$CUR"; }

if [[ "$MODE" == --geri ]]; then
  now="$(readlink -f "$CUR" || true)"
  prev="$(find "$RELS" -mindepth 1 -maxdepth 1 -type d ! -name '.*' | sort | { grep -vx "$now" || true; } | tail -1)"
  [[ -n "$prev" ]] || { echo "dönülecek önceki sürüm yok" >&2; exit 3; }
  switch_to "$prev"; systemctl restart "$USR@$ENV"
  if health; then log "geri dönüldü: $(basename "$prev")"; exit 0; fi
  log "geri dönüş sonrası sağlık denetimi başarısız"; exit 1
fi

log "1) depo"
sudo -u "$USR" -H git -C "$REPO" fetch --quiet origin main
sudo -u "$USR" -H git -C "$REPO" reset --quiet --hard origin/main
sudo -u "$USR" -H git -C "$REPO" clean -fdq -e node_modules -e .next
log "   $(sudo -u "$USR" -H git -C "$REPO" log --oneline -1)"

log "2) paket"
OUTLOG="$(mktemp)"; chmod 644 "$OUTLOG"
# shellcheck disable=SC2024
if ! sudo -u "$USR" -H bash -c "cd '$REPO' && bash ops/vps/paket.sh --env '$ENVF' --out '$RELS'" > "$OUTLOG" 2>&1; then
  tail -40 "$OUTLOG"; rm -f "$OUTLOG"; echo "paket üretilemedi; yayın yapılmadı (çalışan sürüm değişmedi)" >&2; exit 5
fi
NEW="$({ grep -E '^PAKET=' "$OUTLOG" || true; } | tail -1 | cut -d= -f2-)"
{ grep -E '^Tamam:' "$OUTLOG" || true; } | sed 's/^/   /'; rm -f "$OUTLOG"
[[ -n "$NEW" && -d "$NEW" ]] || { echo "paket klasörü bulunamadı" >&2; exit 5; }

log "3) yedek"
mkdir -p "$BK"; chmod 700 "$BK"
DUMP="$BK/yayin-$(date +%Y%m%d-%H%M%S).dump"
# shellcheck disable=SC2024
( umask 077; sudo -u postgres pg_dump -p "$PGPORT" -Fc "$DB" > "$DUMP" )
log "   $DUMP ($(du -h "$DUMP" | cut -f1))"

log "4) migration + seed"
if ! sudo -u "$USR" -H bash -c "set -a; . '$MIGF'; set +a; bash '$REPO/ops/vps/migrate.sh'" 2>&1 | sed 's/^/   /'; then
  echo "migration başarısız; yayın yapılmadı (çalışan sürüm değişmedi). Yedek: $DUMP" >&2; exit 6
fi

log "5) geçiş"
OLD="$(readlink -f "$CUR" 2>/dev/null || true)"
switch_to "$NEW"
systemctl restart "$USR@$ENV"
if health; then
  log "   sağlık: 200 — yayın tamam: $(basename "$NEW")"
else
  log "   sağlık denetimi BAŞARISIZ"; journalctl -u "$USR@$ENV" -n 30 --no-pager | sed 's/^/   /' || true
  if [[ -n "$OLD" && -d "$OLD" ]]; then
    switch_to "$OLD"; systemctl restart "$USR@$ENV"
    if health; then log "   eski sürüme dönüldü: $(basename "$OLD")"; else log "   eski sürüm de sağlıksız!"; fi
  fi
  exit 1
fi

log "6) eski sürümler (son 5 kalır) ve 14 günden eski yayın yedekleri"
KEEP_CUR="$(readlink -f "$CUR")"
find "$RELS" -mindepth 1 -maxdepth 1 -type d ! -name '.*' | sort | head -n -5 | { grep -vx "$KEEP_CUR" || true; } | while read -r d; do
  rm -rf "$d"; log "   silindi $(basename "$d")"
done
find "$BK" -maxdepth 1 -name 'yayin-*.dump' -mtime +14 -delete
find "$RELS" -mindepth 1 -maxdepth 1 -type d -name '.*.yapim' -mtime +1 -exec rm -rf {} +
log "bitti"

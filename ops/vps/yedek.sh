#!/usr/bin/env bash
# OnMuhasebe gece yedeği — /usr/local/sbin/onmuhasebe-yedek (root:root 755); onmuhasebe-yedek@<ortam>.timer her gece 04:15 çalıştırır.
# Kullanım:  sudo onmuhasebe-yedek uretim              → yedek al + doğrula + eskileri temizle
#            sudo onmuhasebe-yedek uretim --geri-dene  → son yedeği geçici veritabanına geri yükle, tablo satır sayılarını canlıyla karşılaştır
# Klasör: /var/backups/onmuhasebe/<ortam>/gece/<YYYYmmdd-HHMMSS>/ (root 700)
#   db.dump      pg_dump -Fc (roller küme düzeyindedir, dökümde yoktur — db-roller.sql yeniden kurar)
#   files.tar.gz /var/lib/onmuhasebe/<ortam>/files (yüklenen dosyalar; şimdilik boş olabilir)
#   SHA256SUMS   özetler;  TAMAM  yalnız tüm doğrulamalar geçince yazılır (yarım yedek TAMAM'sız kalır)
# Saklama: son 14 gece + son 8 haftanın pazar yedeği; yarım klasörler 2 gün sonra silinir.
# Sunucu dışı kopya YOK: aynı diskteki yedek disk / sunucu kaybına karşı korumaz (sağlayıcının haftalık yedeği ayrıca var).
set -euo pipefail
trap 'echo "yedek: beklenmeyen hata, satır $LINENO" >&2' ERR
[[ $EUID -eq 0 ]] || { echo "root olarak (sudo) çalıştırın" >&2; exit 2; }
ENV="${1:-}"; MODE="${2:-yedek}"
[[ "$ENV" == uretim ]] || { echo "ortam: uretim" >&2; exit 2; }
[[ "$MODE" =~ ^(yedek|--geri-dene)$ ]] || { echo "kip: (boş) | --geri-dene" >&2; exit 2; }
cd /
umask 077
USR=onmuhasebe; ENVF="/etc/$USR/$ENV.env"; [[ -r "$ENVF" ]] || { echo "ortam dosyası yok: $ENVF" >&2; exit 2; }
val() { { grep -E "^$1=" "$ENVF" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
PGPORT="$(val OM_PGPORT)"; DB="$(val OM_PGDATABASE)"
[[ "$PGPORT" =~ ^[0-9]+$ && "$DB" =~ ^[a-z_]+$ ]] || { echo "OM_PGPORT / OM_PGDATABASE ortam dosyasında eksik" >&2; exit 2; }
FILES="/var/lib/$USR/$ENV/files"; ROOT="/var/backups/$USR/$ENV/gece"
mkdir -p "$ROOT"; chmod 700 "/var/backups/$USR/$ENV" "$ROOT"
exec 9>"/run/lock/$USR-yedek-$ENV.lock"
flock -n 9 || { echo "başka bir yedek işi sürüyor" >&2; exit 4; }
log() { echo "[$(date +%H:%M:%S)] $*"; }
psqlq() { sudo -u postgres env PGOPTIONS='-c client_min_messages=warning' psql -X -q -At -p "$PGPORT" -v ON_ERROR_STOP=1 "$@"; }
tamamlar() { local d; for d in $(find "$ROOT" -mindepth 1 -maxdepth 1 -type d | sort -r); do if [[ -f "$d/TAMAM" ]]; then echo "$d"; fi; done; }
counts() {
  local t
  psqlq -d "$1" -c "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                    WHERE c.relkind IN ('r','p') AND n.nspname='public' ORDER BY 1" |
  while read -r t; do echo "$t|$(psqlq -d "$1" -c "SELECT count(*) FROM public.\"$t\"")"; done
}

if [[ "$MODE" == --geri-dene ]]; then
  mapfile -t OK < <(tamamlar); LAST="${OK[0]:-}"
  [[ -n "$LAST" ]] || { echo "doğrulanmış yedek yok" >&2; exit 3; }
  T="${DB}_geri_deneme"
  log "geri yükleme denemesi: $(basename "$LAST") → geçici veritabanı $T"
  psqlq -d postgres -c "DROP DATABASE IF EXISTS $T" -c "CREATE DATABASE $T OWNER onmuhasebe_migrator"
  trap 'psqlq -d postgres -c "DROP DATABASE IF EXISTS '"$T"'" >/dev/null 2>&1 || true' EXIT
  TMPD="$(mktemp -d)"; cp "$LAST/db.dump" "$TMPD/"; chown -R postgres "$TMPD"
  sudo -u postgres pg_restore -p "$PGPORT" -d "$T" --exit-on-error "$TMPD/db.dump"; rm -rf "$TMPD"
  A="$(mktemp)"; B="$(mktemp)"; counts "$T" > "$A"; counts "$DB" > "$B"
  if diff -q "$A" "$B" >/dev/null; then
    log "   $(wc -l < "$A") tablo, satır sayıları canlıyla aynı"
  else
    log "   fark var (yedekten sonra yazılan kayıtlar olabilir) — tablo|yedek / tablo|canlı:"
    { diff "$A" "$B" || true; } | awk '/^[<>]/ && ++k <= 40 { print "   " $0 }'
  fi
  rm -f "$A" "$B"
  log "geri yükleme denemesi bitti (geçici veritabanı silindi)"
  exit 0
fi

FREE_MB="$(df -Pm "$ROOT" | awk 'NR==2{print $4}')"
(( FREE_MB > 1024 )) || { echo "diskte 1 GB'tan az boş yer var ($FREE_MB MB); yedek alınmadı" >&2; exit 5; }

D="$ROOT/$(date +%Y%m%d-%H%M%S)"; mkdir -m 700 "$D"
log "yedek: $D"
# shellcheck disable=SC2024
sudo -u postgres pg_dump -p "$PGPORT" -Fc "$DB" > "$D/db.dump"
if [[ -d "$FILES" ]]; then tar -C "$(dirname "$FILES")" -czf "$D/files.tar.gz" "$(basename "$FILES")"
else tar -czf "$D/files.tar.gz" -T /dev/null; fi
( cd "$D" && sha256sum db.dump files.tar.gz > SHA256SUMS )

log "doğrulama"
pg_restore --list "$D/db.dump" > /dev/null
gzip -t "$D/files.tar.gz"
tar -tzf "$D/files.tar.gz" > /dev/null
( cd "$D" && sha256sum -c --quiet SHA256SUMS )
chmod 600 "$D"/*
date -Iseconds > "$D/TAMAM"
log "   tamam: veritabanı $(du -h "$D/db.dump" | cut -f1), dosyalar $(du -h "$D/files.tar.gz" | cut -f1)"

log "saklama (14 gece + 8 pazar)"
mapfile -t OK < <(tamamlar)
declare -A KEEP=(); n=0; w=0
for d in "${OK[@]}"; do
  if (( n < 14 )); then KEEP["$d"]=1; n=$((n+1)); fi
  if (( w < 8 )) && [[ "$(date -d "$(basename "$d" | cut -c1-8)" +%u)" == 7 ]]; then KEEP["$d"]=1; w=$((w+1)); fi
done
while IFS= read -r d; do
  if [[ -f "$d/TAMAM" ]]; then
    if [[ -n "${KEEP[$d]:-}" ]]; then continue; fi
  elif [[ -z "$(find "$d" -maxdepth 0 -mtime +1)" ]]; then continue; fi
  rm -rf "$d"; log "   silindi $(basename "$d")"
done < <(find "$ROOT" -mindepth 1 -maxdepth 1 -type d)
log "bitti"

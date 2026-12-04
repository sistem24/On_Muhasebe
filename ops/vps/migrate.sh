#!/usr/bin/env bash
# OnMuhasebe — sunucuda migration + seed uygulayıcısı. Projenin aracı: `prisma migrate deploy` ve idempotent `prisma/seed.ts`.
# onmuhasebe_migrator bağlantısıyla (DIRECT_URL) çalışır; eşzamanlı çalıştırmayı kilitler, rol yetkilerini ve sonucu doğrular.
# Parola komut satırına ve ekrana yazılmaz: psql bağlantıyı PG* ortam değişkenlerinden alır.
# Kullanım (yayın betiği çağırır; ortam dosyası yüklenmiş kabukta):
#   set -a; . /etc/onmuhasebe/uretim-migrate.env; set +a
#   ops/vps/migrate.sh --status     # uygulanmış / bekleyen (değişiklik yapmaz)
#   ops/vps/migrate.sh              # bekleyenleri uygula + AI sandbox yetkileri + sistem verisi (seed)
# Kurallar: uygulanmış migration dosyası değiştirilmez (Prisma sağlama toplamıyla durur); yalnız ekleyici migration yazılır.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MODE=apply
case "${1:-}" in
  --status) MODE=status ;;
  "") ;;
  *) echo "bilinmeyen seçenek: $1" >&2; exit 2 ;;
esac
[[ -n "${DIRECT_URL:-}" ]] || { echo "DIRECT_URL (onmuhasebe_migrator) tanımlı değil; ortam dosyasını yükleyin." >&2; exit 2; }
[[ -f "$ROOT/node_modules/prisma/build/index.js" ]] || { echo "prisma bulunamadı: önce paket adımı (npm ci --include=dev)." >&2; exit 2; }
if [[ -x /opt/onmuhasebe-node/bin/node ]]; then export PATH="/opt/onmuhasebe-node/bin:$PATH"; fi

# DIRECT_URL → PG* ortam değişkenleri (değerler yalnız bu sürecin ortamında kalır).
eval "$(node -e '
const u = new URL(process.env.DIRECT_URL);
const q = (v) => "\x27" + String(v).replace(/\x27/g, "\x27\\\x27\x27") + "\x27";
const out = { PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username),
  PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)) };
for (const [k, v] of Object.entries(out)) console.log(`export ${k}=${q(v)}`);
')"
export PGCLIENTENCODING=UTF8
# prisma.config.ts adresi DATABASE_URL'den okur: migration ve seed migrator rolüyle çalışır.
export DATABASE_URL="$DIRECT_URL" NODE_ENV=production
PRISMA=(node "$ROOT/node_modules/prisma/build/index.js")
Q() { psql -X -q -v ON_ERROR_STOP=1 -At -c "$1"; }

[[ "$(Q "SELECT current_user")" == onmuhasebe_migrator ]] || { echo "DIRECT_URL onmuhasebe_migrator rolüyle bağlanmalı." >&2; exit 2; }
BAD="$(Q "SELECT count(*) FROM pg_roles WHERE rolname IN ('onmuhasebe_migrator','onmuhasebe_runtime','onmuhasebe_ai_reader') AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)")"
[[ "$BAD" == 0 ]] || { echo "Uygulama rollerinden birinin yetkisi beklenenden yüksek; migration yapılmadı." >&2; exit 3; }

FILES="$(find "$ROOT/prisma/migrations" -mindepth 2 -maxdepth 2 -name migration.sql | wc -l | tr -d ' ')"
applied() {
  if [[ "$(Q "SELECT to_regclass('public._prisma_migrations') IS NOT NULL")" == t ]]; then
    Q "SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"
  else echo 0; fi
}
BEFORE="$(applied)"
echo "migration dosyası $FILES · uygulanmış $BEFORE · bekleyen $((FILES - BEFORE))"
cd "$ROOT"
if [[ "$MODE" == status ]]; then
  "${PRISMA[@]}" migrate status 2>&1 | grep -E "^20[0-9]{12}_|not yet been applied|up to date|failed|modified" || true
  exit 0
fi

LOCK="/tmp/onmuhasebe-migrate.lock"
exec 9>"$LOCK"
flock -n 9 || { echo "Başka bir migration çalışıyor (kilit: $LOCK)." >&2; exit 4; }

if [[ "$BEFORE" != "$FILES" ]]; then
  LOG="$(mktemp)"
  if ! "${PRISMA[@]}" migrate deploy >"$LOG" 2>&1; then
    grep -vE "Datasource|loaded from|Environment variables" "$LOG" >&2 || true
    rm -f "$LOG"
    echo "Migration başarısız. Durum: ops/vps/migrate.sh --status; dönüş için yayın yedeği (pg_restore)." >&2
    exit 5
  fi
  grep -E "^Applying migration|^The following|No pending|All migrations|WARNING|UYARI" "$LOG" || true
  rm -f "$LOG"
  AFTER="$(applied)"
  FAILED="$(Q "SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NULL OR rolled_back_at IS NOT NULL")"
  if [[ "$FAILED" != 0 || "$AFTER" != "$FILES" ]]; then echo "Sonuç tutarsız: uygulanmış $AFTER / $FILES, başarısız kayıt $FAILED." >&2; exit 5; fi
  echo "Tamam: $((AFTER - BEFORE)) migration uygulandı; toplam $AFTER / $FILES."
else
  echo "Bekleyen migration yok."
fi

# AI sandbox: fonksiyonu çalışma rolü çağırır (SECURITY DEFINER; rol okuyucuya üye OLMAZ). Migration kendi rolüne verir;
# çalışma rolüne yetki burada (adlar sunucuya özgü olduğundan migration'da değil). Tekrar çalıştırılabilir.
if [[ "$(Q "SELECT to_regprocedure('ai_sandbox.run_query(text,integer)') IS NOT NULL")" == t ]]; then
  Q "GRANT USAGE ON SCHEMA ai_sandbox TO onmuhasebe_runtime" >/dev/null
  Q "GRANT EXECUTE ON FUNCTION ai_sandbox.run_query(text,integer) TO onmuhasebe_runtime" >/dev/null
  echo "AI sandbox: çalışma rolü yetkileri tamam (sahip $(Q "SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid = 'ai_sandbox.run_query(text,integer)'::regprocedure"))."
else
  echo "UYARI: AI sandbox fonksiyonu yok (rol yetkisi eksik olabilir); AI asistanı hazır katalogla çalışır." >&2
fi

# Sistem verisi (izin kataloğu); üretimde demo firma oluşturulmaz (SEED_DEMO verilmedikçe). Idempotent.
echo "seed (sistem verisi)"
node "$ROOT/node_modules/tsx/dist/cli.mjs" prisma/seed.ts 2>&1 | tail -3

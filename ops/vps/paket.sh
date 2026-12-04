#!/usr/bin/env bash
# OnMuhasebe — sunucu sürüm paketi. Next.js standalone çıktısından tek klasörlük, `node server.js` ile çalışan sürüm üretir.
# Sunucuda servis kullanıcısıyla (onmuhasebe), depo klonunda çalışır; yayın betiği çağırır.
#   ops/vps/paket.sh --env /etc/onmuhasebe/uretim.env --out /srv/onmuhasebe/uretim/releases
# Sonuç: <out>/<YYYYmmdd-HHMMSS>-<kısa-sha>/ (server.js, .next/static, public, release.env). Son satır: PAKET=<klasör>.
# Ortam dosyasıyla derlenir: NEXT_PUBLIC_APP_URL istemci koduna, HSTS_MAX_AGE güvenlik başlıklarına DERLEMEDE yazılır.
# Dosya sır içerir: pakete KOPYALANMAZ, ekrana yazılmaz. Çalışma anında systemd aynı dosyayı EnvironmentFile olarak verir.
set -euo pipefail

ENVFILE=""; OUT=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env) [[ $# -ge 2 ]] || { echo "--env dosya ister" >&2; exit 2; }; ENVFILE="$2"; shift 2 ;;
    --out) [[ $# -ge 2 ]] || { echo "--out klasör ister" >&2; exit 2; }; OUT="$2"; shift 2 ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    *) echo "bilinmeyen seçenek: $1" >&2; exit 2 ;;
  esac
done
[[ "$(uname -s)" == Linux ]] || { echo "Paket Linux'ta üretilmeli." >&2; exit 2; }
[[ -r "$ENVFILE" ]] || { echo "ortam dosyası okunamıyor: --env" >&2; exit 2; }
[[ -n "$OUT" ]] || { echo "çıktı klasörü gerekli: --out" >&2; exit 2; }

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
if [[ -n "$(git status --porcelain)" ]]; then echo "Çalışma ağacı temiz değil; paket yalnız commit edilmiş koddan üretilir." >&2; exit 3; fi
SHA="$(git rev-parse HEAD)"; SHORT="${SHA:0:7}"
NAME="$(date +%Y%m%d-%H%M%S)-$SHORT"; DEST="$OUT/$NAME"
[[ ! -e "$DEST" ]] || { echo "paket klasörü zaten var: $DEST" >&2; exit 3; }

set -a
# shellcheck disable=SC1090
. "$ENVFILE"
set +a
export BUILD_STANDALONE=1 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HUSKY=0
if [[ -x /opt/onmuhasebe-node/bin/node ]]; then export PATH="/opt/onmuhasebe-node/bin:$PATH"; fi
WANT="$(tr -d ' \r\nv' < .node-version)"
[[ "$(node -v)" == "v$WANT" ]] || { echo "Node $(node -v), beklenen v$WANT: önce root ile bash ops/vps/node-kur.sh" >&2; exit 5; }
echo "== Node $(node -v) · npm $(npm -v)"
echo "== $NAME: bağımlılıklar"
# NODE_ENV=production iken npm geliştirme bağımlılıklarını (TypeScript, Tailwind, Prisma CLI) atlar ve derleme düşer.
npm ci --include=dev --no-audit --no-fund
echo "== derleme"
npx prisma generate >/dev/null
npx next build

STANDALONE=".next/standalone"
[[ -f "$STANDALONE/server.js" ]] || { echo "standalone çıktısı yok (.next/standalone/server.js)" >&2; exit 4; }
echo "== paket: $DEST"
mkdir -p "$OUT"
TMP="$OUT/.$NAME.yapim"
rm -rf "$TMP"; mkdir -p "$TMP"
cp -a "$STANDALONE/." "$TMP/"
mkdir -p "$TMP/.next" && cp -a .next/static "$TMP/.next/static"
if [[ -d public ]]; then cp -a public "$TMP/public"; fi
# Ortam dosyası pakete girmemeli. Bulunursa paket REDDEDİLİR (sessizce silmek bir gerilemeyi gizlerdi).
LEAK="$(find "$TMP" -maxdepth 3 -name ".env*" -not -path "*/node_modules/*" -print -quit)"
if [[ -n "$LEAK" ]]; then rm -rf "$TMP"; echo "Pakette ortam dosyası var (${LEAK#"$TMP"/}); paket üretilmedi." >&2; exit 4; fi
printf 'APP_RELEASE=%s\n' "$SHA" > "$TMP/release.env"
mv "$TMP" "$DEST"
echo "Tamam: $DEST ($(du -sh "$DEST" | cut -f1))"
echo "PAKET=$DEST"

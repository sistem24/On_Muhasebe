#!/usr/bin/env bash
# OnMuhasebe — uygulamaya özel Node.js çalışma ortamı. Sistem Node'una (/usr/bin/node) ve komşu projelerin /opt/*-node kurulumlarına
# DOKUNMAZ: yalnız /opt/onmuhasebe-node* ve onmuhasebe@.service drop-in'i yazılır. kurulum-2 kendiliğinden çağırır.
# Kullanım (root, depo klonundan):
#   bash ops/vps/node-kur.sh          → depo kökündeki .node-version sürümünü kurar (kuruluysa yalnız bağ / drop-in denetlenir)
#   bash ops/vps/node-kur.sh --geri   → drop-in kalkar, servis /usr/bin/node ile çalışır (kurulu klasör silinmez)
# nodejs.org/dist/v<X>/node-v<X>-linux-<mimari>.tar.xz + SHASUMS256.txt indirilir, SHA-256 doğrulanır → /opt/onmuhasebe-node-v<X>
# (root:root 755) → /opt/onmuhasebe-node bağı → onmuhasebe@.service.d/node.conf. Servis yeniden başlatılmaz (sonraki yayında devreye girer).
set -euo pipefail
trap 'echo "node-kur: satır $LINENO başarısız" >&2' ERR
[[ $EUID -eq 0 ]] || { echo "root olarak çalıştırın (sudo)" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LINK=/opt/onmuhasebe-node
DROPDIR=/etc/systemd/system/onmuhasebe@.service.d
DROP="$DROPDIR/node.conf"
log() { printf '[%s] %s\n' "$(date +%T)" "$*"; }

if [[ "${1:-}" == --geri ]]; then
  rm -f "$DROP"; rmdir "$DROPDIR" 2>/dev/null || true
  systemctl daemon-reload
  log "drop-in kaldırıldı; onmuhasebe@ bir sonraki başlatmada /usr/bin/node ($(/usr/bin/node -v 2>/dev/null || echo yok)) ile çalışır."
  exit 0
fi

VER="$(tr -d ' \r\nv' < "$ROOT/.node-version")"
[[ "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo ".node-version okunamadı" >&2; exit 3; }
case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) echo "desteklenmeyen mimari: $(uname -m)" >&2; exit 3 ;; esac
DIR="/opt/onmuhasebe-node-v$VER"

if [[ ! -x "$DIR/bin/node" ]]; then
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  F="node-v$VER-linux-$ARCH.tar.xz"; URL="https://nodejs.org/dist/v$VER"
  log "indiriliyor: $URL/$F"
  curl -fsSL --proto '=https' -o "$TMP/$F" "$URL/$F"
  curl -fsSL --proto '=https' -o "$TMP/SHASUMS256.txt" "$URL/SHASUMS256.txt"
  (cd "$TMP" && grep -E "  $F\$" SHASUMS256.txt | sha256sum -c --status) || { echo "SHA-256 doğrulanamadı: $F" >&2; exit 4; }
  log "SHA-256 doğrulandı"
  mkdir -p "$DIR.yeni"
  tar -xJf "$TMP/$F" -C "$DIR.yeni" --strip-components=1 --no-same-owner
  chown -R root:root "$DIR.yeni"; chmod 755 "$DIR.yeni"
  [[ "$("$DIR.yeni/bin/node" -v)" == "v$VER" ]] || { echo "kurulan Node sürümü beklenen değil" >&2; rm -rf "$DIR.yeni"; exit 4; }
  mv -T "$DIR.yeni" "$DIR"
fi
ln -sfn "$DIR" "$LINK.yeni" && mv -Tf "$LINK.yeni" "$LINK"
log "Node $("$LINK/bin/node" -v) → $LINK"

mkdir -p "$DROPDIR"
cat > "$DROP" <<CONF
# node-kur.sh yazar. Uygulamaya özel Node ($LINK → $DIR). Geri dönüş: bash ops/vps/node-kur.sh --geri
[Service]
ExecStart=
ExecStart=$LINK/bin/node server.js
CONF
chmod 644 "$DROP"
systemctl daemon-reload
log "drop-in: $DROP"

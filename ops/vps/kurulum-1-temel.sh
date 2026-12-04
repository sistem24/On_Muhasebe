#!/usr/bin/env bash
# OnMuhasebe — ortak sunucuda bu projenin temel kurulumu. ROOT olarak; tekrar çalıştırılabilir (var olanı değiştirmez).
#   sudo bash kurulum-1-temel.sh
# Sistem genelindeki bileşenlere (paketler, nginx.conf, 00-varsayilan, nftables, sshd, fail2ban) ve komşu projelere (santiyepro,
# ustaservis, opusemlak) DOKUNMAZ; yalnız bu projenin payı:
#   1. "onmuhasebe" sistem kullanıcısı (giriş kabuğu yok, ev /srv/onmuhasebe).
#   2. Klasörler: /srv/onmuhasebe/uretim/{repo,releases}, /var/lib/onmuhasebe/uretim/files, /etc/onmuhasebe (root:onmuhasebe 750),
#      /var/backups/onmuhasebe/uretim (root 700).
#   3. GitHub salt okunur depo anahtarı (deploy key); github.com sunucu anahtarı GitHub'ın yayımladığı parmak iziyle doğrulanır.
#   4. Ayrı PostgreSQL kümesi <sürüm>/onmuhasebe, port 5440, yalnız localhost; roller + veritabanı (db-roller.sql).
#      Parolalar rastgele; ekrana / komut satırına yazılmaz (psql'e standart girdiden).
#   5. Ortam dosyaları (yoksa): /etc/onmuhasebe/uretim.env (uygulama; root:onmuhasebe 640) ve uretim-migrate.env (migration rolü).
# Önce yalnız okuyan denetim: port 5440 ve küme adı boş mu; doluysa DURUR.
# Sonunda depo anahtarının AÇIK kısmı yazdırılır: GitHub → sistem24/On_Muhasebe → Settings → Deploy keys → Add (Allow write access KAPALI).
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "root olarak çalıştırın (sudo)" >&2; exit 2; }
cd /   # sudo -u postgres / onmuhasebe çağıranın klasörüne erişemez
ENV=uretim; PGPORT=5440; DB=onmuhasebe; USR=onmuhasebe
OPS="$(cd "$(dirname "$0")" && pwd)"
GITHUB_ED25519="SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU"   # docs.github.com "GitHub's SSH key fingerprints"
log() { printf '[%s] %s\n' "$(date +%T)" "$*"; }

log "0) ön denetim (yalnız okuma)"
PGVER="$(find /usr/lib/postgresql -mindepth 1 -maxdepth 1 -printf '%f\n' | sort -V | tail -1)"
[[ "$PGVER" =~ ^[0-9]+$ ]] || { echo "PostgreSQL sunucu paketi bulunamadı" >&2; exit 3; }
CLUSTER_EXISTS=0
if pg_lsclusters --no-header | awk '{print $1"/"$2}' | grep -qx "$PGVER/$DB"; then CLUSTER_EXISTS=1; fi
if [[ $CLUSTER_EXISTS == 0 ]] && ss -ltnH | awk '{print $4}' | grep -qE "[:.]$PGPORT\$"; then
  echo "port $PGPORT başka bir süreç tarafından kullanılıyor; küme açılmadı" >&2; exit 3
fi
command -v git >/dev/null || { echo "git kurulu değil (sistem paketi; ortak kurulum)" >&2; exit 3; }

log "1) kullanıcı"
id "$USR" >/dev/null 2>&1 || useradd --system --home-dir "/srv/$USR" --create-home --shell /usr/sbin/nologin "$USR"
chmod 750 "/srv/$USR"

log "2) klasörler"
install -d -m 750 -o "$USR" -g "$USR" "/srv/$USR/$ENV" "/srv/$USR/$ENV/repo" "/srv/$USR/$ENV/releases"
install -d -m 700 -o "$USR" -g "$USR" "/var/lib/$USR" "/var/lib/$USR/$ENV" "/var/lib/$USR/$ENV/files"
install -d -m 750 -o root -g "$USR" "/etc/$USR"
install -d -m 700 -o root -g root "/var/backups/$USR" "/var/backups/$USR/$ENV"

log "3) GitHub depo anahtarı"
SSHD="/srv/$USR/.ssh"; KEY="$SSHD/github_deploy"
install -d -m 700 -o "$USR" -g "$USR" "$SSHD"
[[ -f "$KEY" ]] || sudo -u "$USR" ssh-keygen -q -t ed25519 -N "" -C "onmuhasebe-vps-deploy" -f "$KEY"
TMPK="$(mktemp)"
# OpenSSH 10.2 (Ubuntu 26.04): ssh-keyscan çıktısı doğrudan dosyaya yönlendirilince boş kalıyor; boru ile yazılır.
for _ in 1 2 3; do
  ssh-keyscan -T 10 -t ed25519 github.com 2>/dev/null | cat > "$TMPK" || true
  if [[ -s "$TMPK" ]]; then break; fi
  sleep 5
done
FP="$(ssh-keygen -lf "$TMPK" 2>/dev/null | awk '{print $2}' || true)"
if [[ "$FP" != "$GITHUB_ED25519" ]]; then rm -f "$TMPK"; echo "github.com anahtarı yayımlanan parmak iziyle UYUŞMUYOR (${FP:-boş}); durduruldu" >&2; exit 3; fi
install -m 644 -o "$USR" -g "$USR" "$TMPK" "$SSHD/known_hosts"; rm -f "$TMPK"
printf 'Host github.com\n  IdentityFile %s\n  IdentitiesOnly yes\n  StrictHostKeyChecking yes\n' "$KEY" > "$SSHD/config"
chown "$USR:$USR" "$SSHD/config"; chmod 600 "$SSHD/config"

log "4) PostgreSQL kümesi $PGVER/$DB (port $PGPORT)"
if [[ $CLUSTER_EXISTS == 0 ]]; then
  pg_createcluster "$PGVER" "$DB" --port "$PGPORT" --start-conf auto --locale en_US.UTF-8 --encoding UTF8 \
    -- --auth-local=peer --auth-host=scram-sha-256 >/dev/null
fi
if ! pg_ctlcluster "$PGVER" "$DB" status >/dev/null 2>&1; then pg_ctlcluster "$PGVER" "$DB" start; fi
systemctl enable "postgresql@$PGVER-$DB" >/dev/null 2>&1 || true
LISTEN="$(sudo -u postgres psql -X -p "$PGPORT" -Atc "show listen_addresses")"
if [[ "$LISTEN" != localhost ]]; then echo "uyarı: listen_addresses=$LISTEN (localhost beklenir)" >&2; fi

ENVF="/etc/$USR/$ENV.env"; MIGF="/etc/$USR/$ENV-migrate.env"
if [[ -f "$ENVF" && -f "$MIGF" ]]; then
  log "   ortam dosyaları var; parolalar değiştirilmedi (roller / veritabanı yalnız denetlenir)"
  { printf '\\set migrator_pw x\n\\set runtime_pw x\n\\set db %s\n' "$DB"; cat "$OPS/db-roller.sql"; } |
    sudo -u postgres psql -X -q -p "$PGPORT" -v ON_ERROR_STOP=1 >/dev/null
else
  [[ ! -f "$ENVF" && ! -f "$MIGF" ]] || { echo "ortam dosyalarından yalnız biri var ($ENVF / $MIGF); elle inceleyin" >&2; exit 4; }
  MPW="$(openssl rand -hex 32)"; RPW="$(openssl rand -hex 32)"
  # Parolalar psql'e standart girdiden (\set): süreç listesinde ve kabuk geçmişinde görünmez.
  { printf '\\set migrator_pw %s\n\\set runtime_pw %s\n\\set db %s\n' "$MPW" "$RPW" "$DB"; cat "$OPS/db-roller.sql"; } |
    sudo -u postgres psql -X -q -p "$PGPORT" -v ON_ERROR_STOP=1 >/dev/null
  umask 027
  cat > "$MIGF" <<EOF
# OnMuhasebe $ENV — migration rolü (ops/vps/migrate.sh). kurulum-1-temel.sh üretti ($(date +%F)). SIR İÇERİR. Uygulama servisi okumaz.
DIRECT_URL="postgresql://onmuhasebe_migrator:$MPW@127.0.0.1:$PGPORT/$DB?schema=public"
EOF
  cat > "$ENVF" <<EOF
# OnMuhasebe $ENV — uygulama ortamı (systemd EnvironmentFile). kurulum-1 üretti ($(date +%F)); kurulum-2 eksikleri tamamlar.
# SIR İÇERİR: kopyalamayın, paylaşmayın. Değişiklikten sonra: sudo onmuhasebe-yayin $ENV
NODE_ENV=production
TZ=Europe/Istanbul
DATABASE_URL="postgresql://onmuhasebe_runtime:$RPW@127.0.0.1:$PGPORT/$DB?schema=public"
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
OM_PGPORT=$PGPORT
OM_PGDATABASE=$DB
EOF
  unset MPW RPW
  chown root:"$USR" "$ENVF" "$MIGF"; chmod 640 "$ENVF" "$MIGF"
  log "   roller + veritabanı kuruldu; ortam dosyaları yazıldı (değerler gösterilmez)"
fi
ROLES="$(sudo -u postgres psql -X -p "$PGPORT" -Atc "select count(*) from pg_roles where rolname in ('onmuhasebe_migrator','onmuhasebe_runtime','onmuhasebe_ai_reader') and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)")"
[[ "$ROLES" == 3 ]] || { echo "uygulama rolleri beklenen durumda değil ($ROLES/3)" >&2; exit 4; }
pg_lsclusters --no-header | grep -E "^$PGVER +$DB "

echo
echo "== GitHub'a eklenecek depo anahtarı (AÇIK anahtar; github.com/sistem24/On_Muhasebe → Settings → Deploy keys; Allow write access KAPALI):"
cat "$KEY.pub"
echo "Sonra: Node (sudo bash $OPS/node-kur.sh), sertifika (certbot), ardından: sudo bash $OPS/kurulum-2-uygulama.sh muhasebecim.pro [korumali|acik]"

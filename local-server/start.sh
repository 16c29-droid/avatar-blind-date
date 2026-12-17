#!/usr/bin/env bash
# Runs the whole app on this computer: local Supabase (Docker), the production build
# on a local Node server, and Caddy for HTTPS so phones on the same Wi-Fi can use
# the camera. Nothing talks to Lovable Cloud. See local-server/README.md.
#
#   local-server/start.sh            # start (Ctrl+C stops the app; the DB keeps running)
#   LAN_IP=192.168.0.10 local-server/start.sh   # pin the address phones should use
#   LAN_IFACE=wlan0 local-server/start.sh       # use that card's address, whatever it is
#   local-server/stop.sh             # stop the DB containers too
#   admin page (this computer only): http://localhost:8090
#
# Unless LAN_IP is pinned, the address is re-checked every 15 s; when it changes
# (new Wi-Fi, new DHCP lease) the script restarts itself and rebuilds for it.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "$here/.." && pwd)"
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"

APP_PORT="${APP_PORT:-3000}"
ADMIN_PORT="${ADMIN_PORT:-8090}"
HTTPS_PORT="${HTTPS_PORT:-8443}"
SUPABASE_API_PORT=54321
export APP_PORT HTTPS_PORT SUPABASE_API_PORT ADMIN_PORT

# Everything below also goes to logs/server.log, which the admin page shows
# (set up once; a restart for a new address keeps the same tee).
mkdir -p "$here/logs"
log_file="$here/logs/server.log"
if [[ -z "${LOCAL_SERVER_TEE:-}" ]]; then
  if [[ -f "$log_file" && $(stat -c %s "$log_file") -gt 5000000 ]]; then mv "$log_file" "$log_file.1"; fi
  exec > >(tee -a "$log_file") 2>&1
  export LOCAL_SERVER_TEE=1
fi
echo "===== start.sh $(date '+%F %T')"
pinned_ip="${LAN_IP:-}"

say() { printf '\033[1;35m[local-server]\033[0m %s\n' "$*"; }
need() { command -v "$1" >/dev/null || { say "missing '$1' — see local-server/README.md"; exit 1; }; }
need docker; need supabase; need bun; need caddy

# 1. Database: copy the schema Lovable keeps in drizzle/migrations, then start or update.
migrations="$here/supabase/migrations"
mkdir -p "$migrations"
for sql in "$app"/drizzle/migrations/[0-9]*.sql; do
  base="$(basename "$sql")"            # 0000_create_dating_tables.sql
  num="${base%%_*}"                    # 0000
  version=$((20000101000000 + 10#$num))
  cp "$sql" "$migrations/${version}_${base#*_}"
done
# Tables this setup adds on top (numbered after Lovable's: 20000101001000 + n).
for sql in "$here"/extra-migrations/[0-9]*.sql; do
  [ -e "$sql" ] || continue
  base="$(basename "$sql")"
  num="${base%%_*}"
  cp "$sql" "$migrations/$((20000101001000 + 10#$num))_${base#*_}"
done
# Run the CLI from this folder: started from the repo root it would also read
# Lovable's supabase/config.toml there and look for the wrong project.
cd "$here"
if supabase status --workdir "$here" >/dev/null 2>&1; then
  say "Supabase already running"
else
  say "starting Supabase (first run downloads Docker images)"
  supabase start --workdir "$here" >/dev/null || supabase status --workdir "$here" >/dev/null
fi
supabase migration up --workdir "$here" >/dev/null
eval "$(supabase status -o env --workdir "$here" 2>/dev/null | grep -E '^(API_URL|DB_URL|PUBLISHABLE_KEY|SERVICE_ROLE_KEY)=')"

# 2. Address phones use. Default: the hotspot this computer runs, if any (a Wi-Fi
#    card in AP mode, e.g. NetworkManager's hotspot at 10.42.0.1), else this
#    computer's address on its main network.
hotspot_ip() {
  command -v iw >/dev/null || return 0
  local dev
  for dev in $(iw dev 2>/dev/null | awk '$1 == "Interface" {d = $2} $1 == "type" && $2 == "AP" {print d}'); do
    ip -4 -o addr show dev "$dev" 2>/dev/null | awk '{sub(/\/.*/, "", $4); print $4; exit}'
  done | head -n 1
}
detect_ip() {
  if [[ -n "${LAN_IFACE:-}" ]]; then
    ip -4 -o addr show dev "$LAN_IFACE" 2>/dev/null | awk '{sub(/\/.*/, "", $4); print $4; exit}' || true
    return 0
  fi
  local h
  h="$(hotspot_ip || true)"
  if [[ -n "$h" ]]; then echo "$h"; return 0; fi
  ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}' || true
}
LAN_IP="${pinned_ip:-$(detect_ip)}"
LAN_IP="${LAN_IP:-127.0.0.1}"
export LAN_IP
public_url="https://$LAN_IP:$HTTPS_PORT"

# 3. Production build. The browser's Supabase URL is baked in at build time, so rebuild
#    when the address, the code or the Live2D files change.
# Face tracking files (MediaPipe wasm + model) are served from here too, so a
# hotspot without internet still works. Builds that predate VITE_MEDIAPIPE_BASE
# ignore it and use the CDN.
mediapipe="$app/public/mediapipe"
model_url="https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
(cd "$app" && bun install --frozen-lockfile >/dev/null)
mkdir -p "$mediapipe/wasm"
cp -u "$app"/node_modules/@mediapipe/tasks-vision/wasm/* "$mediapipe/wasm/"
if [[ ! -s "$mediapipe/face_landmarker.task" ]]; then
  say "downloading the face model (3.6 MB, once)"
  curl -fsSL --retry 3 -o "$mediapipe/face_landmarker.task.part" "$model_url"
  mv "$mediapipe/face_landmarker.task.part" "$mediapipe/face_landmarker.task"
fi

stamp="mp1|$(git -C "$app" rev-parse HEAD)|$(git -C "$app" status --porcelain | sha1sum)|$LAN_IP|$HTTPS_PORT|$(ls -l "$app/public/live2d" 2>/dev/null | sha1sum)"
if [[ ! -f "$app/.output/server/index.mjs" || "$(cat "$here/.build-stamp" 2>/dev/null)" != "$stamp" ]]; then
  say "building for $public_url"
  (cd "$app" &&
    NITRO_PRESET=node-server \
      VITE_MEDIAPIPE_BASE=/mediapipe \
      VITE_SUPABASE_URL="$public_url/sb" \
      VITE_SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" \
      VITE_SUPABASE_PROJECT_ID=local \
      bun run build >/dev/null)
  echo "$stamp" >"$here/.build-stamp"
fi

# 4. App server (server functions use the service key and reach Supabase directly).
say "starting the app on 127.0.0.1:$APP_PORT"
(cd "$app" &&
  HOST=127.0.0.1 PORT="$APP_PORT" NODE_ENV=production \
    SUPABASE_URL="$API_URL" \
    SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" \
    SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
    exec bun .output/server/index.mjs) &
app_pid=$!

# Admin page: 127.0.0.1 only; reads the database, sends notices (see admin.ts).
(cd "$here" &&
  API_URL="$API_URL" DB_URL="$DB_URL" PUBLIC_URL="$public_url" SERVER_LOG="$log_file" \
  SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
    exec bun admin.ts) &
admin_pid=$!
trap 'kill "$app_pid" "$admin_pid" 2>/dev/null || true' EXIT INT TERM

# 5. HTTPS in front of the app and Supabase.
export CADDY_CA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/caddy/pki/authorities/local"
say "ready:"
say "  this computer : https://localhost:$HTTPS_PORT"
say "  phones (Wi-Fi): $public_url"
say "  (browsers warn about the certificate once; optional CA: $public_url/local-ca.crt)"
say "  admin page    : http://localhost:$ADMIN_PORT (this computer only)"
export LOCAL_SERVER_DIR="$here"
caddy run --adapter caddyfile --config "$here/Caddyfile" &
caddy_pid=$!
trap 'kill "$app_pid" "$admin_pid" "$caddy_pid" 2>/dev/null || true' EXIT INT TERM

# 6. Follow the address: rebuild and restart when it changes, unless pinned.
while kill -0 "$caddy_pid" 2>/dev/null; do
  sleep 15
  [[ -n "$pinned_ip" ]] && continue
  new_ip="$(detect_ip)"
  if [[ -n "$new_ip" && "$new_ip" != "$LAN_IP" ]]; then
    say "address changed: $LAN_IP -> $new_ip, restarting for the new address"
    kill "$app_pid" "$admin_pid" "$caddy_pid" 2>/dev/null || true
    wait "$app_pid" "$admin_pid" "$caddy_pid" 2>/dev/null || true
    trap - EXIT INT TERM
    exec env -u LAN_IP "$here/start.sh"
  fi
done
wait "$caddy_pid"

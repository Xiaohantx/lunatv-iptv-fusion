#!/bin/sh
set -eu

PORT="${PORT:-8080}"
LUNATV_PORT="${LUNATV_PORT:-3000}"
IPTV_PORT="${IPTV_PORT:-1905}"

IPTV_PASS_RAW="${mpass:-${IPTV_PASS:-}}"
IPTV_PASS="$(printf '%s' "$IPTV_PASS_RAW" | sed 's#^/*##; s#/*$##')"
if [ -n "$IPTV_PASS" ]; then
  export mpass="$IPTV_PASS"
  export IPTV_PASS="$IPTV_PASS"
else
  unset mpass 2>/dev/null || true
  export IPTV_PASS=""
fi

export mport="$IPTV_PORT"
export mdataDir="${mdataDir:-/iptv/data}"
mkdir -p "$mdataDir"

if [ -z "${mhost:-}" ] && [ -n "${PUBLIC_URL:-}" ]; then
  export mhost="$PUBLIC_URL"
fi

export IPTV_PORT="$IPTV_PORT"
export IPTV_INTERNAL_URL="${IPTV_INTERNAL_URL:-http://127.0.0.1:${IPTV_PORT}}"
export NEXT_PUBLIC_SITE_NAME="${NEXT_PUBLIC_SITE_NAME:-LunaTV}"

USE_EMBEDDED_REDIS=0
if [ "${EMBEDDED_REDIS:-1}" != "0" ] && [ "${EMBEDDED_REDIS:-1}" != "false" ]; then
  if [ -z "${NEXT_PUBLIC_STORAGE_TYPE:-}" ] && [ -z "${KVROCKS_URL:-}" ] && [ -z "${REDIS_URL:-}" ] && [ -z "${UPSTASH_URL:-}" ]; then
    USE_EMBEDDED_REDIS=1
  elif [ "${NEXT_PUBLIC_STORAGE_TYPE:-}" = "redis" ] && [ -z "${REDIS_URL:-}" ]; then
    USE_EMBEDDED_REDIS=1
  fi
fi

if [ "$USE_EMBEDDED_REDIS" = "1" ]; then
  export NEXT_PUBLIC_STORAGE_TYPE="redis"
  export REDIS_URL="redis://127.0.0.1:6379"
  export USERNAME="${USERNAME:-admin}"
else
  export NEXT_PUBLIC_STORAGE_TYPE="${NEXT_PUBLIC_STORAGE_TYPE:-localstorage}"
fi

mkdir -p /etc/nginx/http.d /run/nginx /var/lib/nginx/tmp

IPTV_PASS_LOCATION=""
if [ -n "$IPTV_PASS" ]; then
  if printf '%s' "$IPTV_PASS" | grep -Eq '^[A-Za-z0-9._-]+$'; then
    IPTV_PASS_LOCATION="
    location = /${IPTV_PASS} {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location ^~ /${IPTV_PASS}/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }"
  else
    echo "[fusion] WARNING: IPTV_PASS contains unsupported characters for Nginx path prefix; skipping /<IPTV_PASS>/ route." >&2
  fi
fi

cat > /etc/nginx/http.d/default.conf <<EOF
server {
    listen ${PORT} default_server;
    server_name _;

    proxy_redirect ~^https?://(?:localhost|127\\.0\\.0\\.1)(?::[0-9]+)?(/.*)$ \$forwarded_proto://\$http_host\$1;

    # ---- LunaTV explicit static/API/app routes ----
    location ^~ /_next/ {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location ^~ /api/ {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    location ^~ /icons/ {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
    }

    location = /favicon.ico { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /manifest.json { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /manifest.webmanifest { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /logo.png { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /robots.txt { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /sw.js { proxy_pass http://127.0.0.1:${LUNATV_PORT}; }
    location = /admin { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }
    location = /live { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }
    location = /play { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }
    location = /search { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }
    location = /douban { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }
    location = /login { proxy_pass http://127.0.0.1:${LUNATV_PORT}; proxy_http_version 1.1; proxy_set_header Host \$http_host; proxy_set_header X-Forwarded-Host \$http_host; proxy_set_header X-Forwarded-Proto \$forwarded_proto; }

    # PWA workbox assets & screenshots must match before IPTV channel regex
    location ~ "^/workbox-.*\\.js$" {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
    }

    location ~ "^/screenshot[0-9]+\\.png$" {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
    }

    # ---- IPTV proxy, relay, assets, logos & subscriptions ----
    location ^~ /proxy/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location ^~ /relay/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location ^~ /logo-cache/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location ^~ /logo-pack/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location ^~ /player-assets/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
    }

    location ^~ /assets/ {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
    }

    location = /interface.m3u {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location = /interface.txt {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location = /m3u {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location = /txt {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    location = /playback.xml {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
    }

    # All IPTV extractor channel short-IDs
    location ~ "^/(?:[0-9]{6,12}|[a-z0-9]+-[^/]+)$" {
        proxy_pass http://127.0.0.1:${IPTV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
${IPTV_PASS_LOCATION}

    # ---- LunaTV frontend & SSR ----
    location / {
        proxy_pass http://127.0.0.1:${LUNATV_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$connection_upgrade;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Forwarded-Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
EOF

nginx -t

REDIS_PID=""
IPTV_PID=""
LUNATV_PID=""
NGINX_PID=""

cleanup() {
  echo "[fusion] Shutting down services..." >&2
  for pid in "$NGINX_PID" "$LUNATV_PID" "$IPTV_PID"; do
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  sleep 1
  if [ -n "$REDIS_PID" ] && kill -0 "$REDIS_PID" 2>/dev/null; then
    kill -TERM "$REDIS_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}
trap cleanup TERM INT

if [ "$USE_EMBEDDED_REDIS" = "1" ]; then
  REDIS_DIR="${mdataDir}/redis"
  mkdir -p "$REDIS_DIR"
  echo "[fusion] Starting embedded Redis on 127.0.0.1:6379 (dir: ${REDIS_DIR})..."
  redis-server \
    --bind 127.0.0.1 \
    --port 6379 \
    --dir "$REDIS_DIR" \
    --appendonly yes \
    --appendfsync everysec \
    --save "" \
    --maxmemory "${REDIS_MAXMEMORY:-32mb}" \
    --maxmemory-policy noeviction \
    --daemonize no &
  REDIS_PID=$!

  r=0
  while [ "$r" -lt 20 ]; do
    if redis-cli -h 127.0.0.1 -p 6379 ping 2>/dev/null | grep -q PONG; then
      break
    fi
    if ! kill -0 "$REDIS_PID" 2>/dev/null; then
      echo "[fusion] Embedded Redis exited during startup" >&2
      cleanup
      exit 1
    fi
    r=$((r + 1))
    sleep 0.5
  done
  if ! redis-cli -h 127.0.0.1 -p 6379 ping 2>/dev/null | grep -q PONG; then
    echo "[fusion] Embedded Redis failed to respond within 10s" >&2
    cleanup
    exit 1
  fi
fi

echo "[fusion] Starting akiralereal/iptv on 127.0.0.1:${IPTV_PORT}..."
(cd /iptv && ulimit -c 0 && NODE_OPTIONS="${IPTV_NODE_OPTIONS:---max-old-space-size=160}" exec node app.js) &
IPTV_PID=$!

echo "[fusion] Starting LunaTV on 127.0.0.1:${LUNATV_PORT}..."
(cd /app/lunatv && PORT="$LUNATV_PORT" HOSTNAME=127.0.0.1 NODE_OPTIONS="${LUNATV_NODE_OPTIONS:---max-old-space-size=192}" exec node start.js) &
LUNATV_PID=$!

i=0
while [ "$i" -lt 40 ]; do
  if nc -z 127.0.0.1 "${LUNATV_PORT}" 2>/dev/null; then
    break
  fi
  if ! kill -0 "$LUNATV_PID" 2>/dev/null; then
    echo "[fusion] LunaTV exited during startup" >&2
    cleanup
    exit 1
  fi
  i=$((i + 1))
  sleep 0.5
done

echo "[fusion] Starting Nginx gateway on 0.0.0.0:${PORT}..."
nginx -g 'daemon off;' &
NGINX_PID=$!

while true; do
  for pid in "$REDIS_PID" "$IPTV_PID" "$LUNATV_PID" "$NGINX_PID"; do
    if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
      echo "[fusion] Process $pid exited unexpectedly; terminating container." >&2
      cleanup
      exit 1
    fi
  done
  sleep 2
done

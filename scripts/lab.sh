#!/usr/bin/env bash
# Start a disposable b.tree lab from the same steps as scripts/e2e.sh, but keep
# it running until Ctrl+C. No Playwright tests or security scans are started.
#
#   scripts/lab.sh                         # loopback only
#   LAB_HOST=192.0.2.76 scripts/lab.sh  # use your Mac IP for container security tools
#
# The script resets only the fixed btree-app-lab Compose project, including
# that project's volumes at startup and cleanup. It never touches the
# development database or the btree-test Compose project.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)

usage() {
  cat <<'U'
usage: scripts/lab.sh

Starts a disposable web+API lab and waits until Ctrl+C. No tests or scans are run.
Use only on systems you own or are explicitly authorized to test.

Environment:
  LAB_HOST            Numeric IPv4 to publish web/API (default 127.0.0.1)
  LAB_WEB_PORT        Web port (default 9000)
  LAB_API_PORT        API port (default 8102)
  LAB_DB_PORT         Loopback-only MariaDB port (default 33306)
  LAB_REDIS_PORT      Loopback-only Redis port (default 63790)
  LAB_LOG_DIR         Log directory (default: a new temporary directory)

The Compose project is fixed to btree-app-lab; other project names are rejected.
LAB_HOST=192.0.2.76 exposes web and API on that specific address through a
fixed localhost TCP forwarder. It does not bind 0.0.0.0. Database and Redis
always publish on 127.0.0.1 only. Startup and Ctrl+C reset only btree-app-lab
and its volumes.
U
}

die() { echo "error: $*" >&2; exit 1; }
if [[ ${1:-} == -h || ${1:-} == --help || ${1:-} == help ]]; then
  usage
  exit 0
fi
[[ $# -eq 0 ]] || { usage >&2; exit 1; }

LAB_HOST=${LAB_HOST:-127.0.0.1}
LAB_WEB_PORT=${LAB_WEB_PORT:-9000}
LAB_API_PORT=${LAB_API_PORT:-8102}
LAB_DB_PORT=${LAB_DB_PORT:-33306}
LAB_REDIS_PORT=${LAB_REDIS_PORT:-63790}
if [[ -n ${LAB_COMPOSE_PROJECT:-} && $LAB_COMPOSE_PROJECT != btree-app-lab ]]; then
  die "LAB_COMPOSE_PROJECT is fixed to btree-app-lab"
fi
LAB_COMPOSE_PROJECT=btree-app-lab

valid_ipv4() {
  local host=$1 octet
  local -a octets
  [[ $host =~ ^[0-9]+[.][0-9]+[.][0-9]+[.][0-9]+$ ]] || return 1
  IFS=. read -r -a octets <<< "$host"
  for octet in "${octets[@]}"; do
    [[ $octet =~ ^(0|[1-9][0-9]{0,2})$ ]] || return 1
    ((10#$octet <= 255)) || return 1
  done
}
valid_ipv4 "$LAB_HOST" || die "LAB_HOST must be a canonical numeric IPv4 address"
first_octet=${LAB_HOST%%.*}
if [[ $LAB_HOST != 127.0.0.1 ]]; then
  ((10#$first_octet != 0 && 10#$first_octet != 127 && 10#$first_octet < 224)) || \
    die "LAB_HOST must be 127.0.0.1 or a non-loopback unicast IPv4 address"
fi
seen_ports=' '
for pair in LAB_WEB_PORT:$LAB_WEB_PORT LAB_API_PORT:$LAB_API_PORT LAB_DB_PORT:$LAB_DB_PORT LAB_REDIS_PORT:$LAB_REDIS_PORT; do
  name=${pair%%:*}
  value=${pair##*:}
  [[ $value =~ ^[0-9]{1,5}$ ]] || die "$name must be a decimal port"
  value=$((10#$value))
  ((value >= 1 && value <= 65535)) || die "$name is outside 1..65535"
  printf -v "$name" '%d' "$value"
  [[ $seen_ports != *" $value "* ]] || die "$name duplicates port $value"
  seen_ports+="$value "
done
for tool in docker pnpm node curl lsof; do
  command -v "$tool" >/dev/null 2>&1 || die "missing required tool: $tool"
done
LAB_LOG_DIR=${LAB_LOG_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/btree-lab.XXXXXX")}
mkdir -p "$LAB_LOG_DIR"
LAB_LOG_DIR=$(cd "$LAB_LOG_DIR" && pwd)
compose=(docker compose -p "$LAB_COMPOSE_PROJECT" -f "$root/infra/test/compose.yml")
server_pid=
web_pid=
proxy_pid=

cleanup() {
  trap - EXIT
  for pid in "$web_pid" "$proxy_pid" "$server_pid"; do
    [[ -n $pid ]] && kill "$pid" 2>/dev/null || true
  done
  for pid in "$web_pid" "$proxy_pid" "$server_pid"; do
    [[ -n $pid ]] && wait "$pid" 2>/dev/null || true
  done
  "${compose[@]}" down --volumes >/dev/null 2>&1 || true
}
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
trap cleanup EXIT

wait_for() {
  local url=$1 logfile=$2
  for ((i = 0; i < 60; i++)); do
    curl -sf -o /dev/null "$url" && return 0
    sleep 1
  done
  echo "No answer from $url:" >&2
  cat "$logfile" >&2
  return 1
}

http_origin() {
  local host=$1 port=$2
  if [[ $port == 80 ]]; then
    printf 'http://%s\n' "$host"
  else
    printf 'http://%s:%s\n' "$host" "$port"
  fi
}
web_url=$(http_origin "$LAB_HOST" "$LAB_WEB_PORT")
api_url=$(http_origin "$LAB_HOST" "$LAB_API_PORT")
# http.server.ts binds "localhost"; make its bind and the proxy upstream IPv4
# agree with the literal 127.0.0.1/LAN health checks on every Mac.
node_options="${NODE_OPTIONS:+$NODE_OPTIONS }--dns-result-order=ipv4first"

# ci.env supplies the disposable test credentials. These overrides keep all
# state in the dedicated test containers and publish them on loopback only.
export ENVIRONMENT=ci NODE_ENV=ci
export DB_PORT="$LAB_DB_PORT" REDIS_PORT="$LAB_REDIS_PORT"
export TEST_DB_PORT="127.0.0.1:$LAB_DB_PORT" TEST_REDIS_PORT="127.0.0.1:$LAB_REDIS_PORT"
export DB_HOSTNAME=127.0.0.1 REDIS_HOSTNAME=127.0.0.1
export PORT="$LAB_API_PORT" URL="$api_url" FRONTEND="$web_url"
export AUTHORIZED="$web_url"
unset CONTAINER

echo "Reset only Compose project $LAB_COMPOSE_PROJECT"
"${compose[@]}" down --volumes
for port in "$LAB_WEB_PORT" "$LAB_API_PORT" "$LAB_DB_PORT" "$LAB_REDIS_PORT"; do
  if lsof -t -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    die "port $port is already in use after resetting $LAB_COMPOSE_PROJECT"
  fi
done
echo "Start disposable dependencies"
"${compose[@]}" up -d --wait

echo "Build and migrate the API"
cd "$root/apps/server"
pnpm install --frozen-lockfile
pnpm run build
pnpm run migrate
pnpm exec knex seed:run
node dist/demo.bootstrap.js >/dev/null
NODE_OPTIONS="$node_options" node dist/app.bootstrap.js >"$LAB_LOG_DIR/server.log" 2>&1 &
server_pid=$!
wait_for "http://localhost:$LAB_API_PORT/api/v1/openapi.json" "$LAB_LOG_DIR/server.log"

api_log=$LAB_LOG_DIR/server.log
if [[ $LAB_HOST != 127.0.0.1 ]]; then
  echo "Start fixed localhost TCP forwarder on $LAB_HOST:$LAB_API_PORT"
  NODE_OPTIONS="$node_options" LAB_HOST="$LAB_HOST" LAB_API_PORT="$LAB_API_PORT" \
    node "$root/scripts/lab-proxy.mjs" >"$LAB_LOG_DIR/proxy.log" 2>&1 &
  proxy_pid=$!
  api_log=$LAB_LOG_DIR/proxy.log
fi
wait_for "$api_url/api/v1/openapi.json" "$api_log"

echo "Build and start the web app"
cd "$root/apps/web"
pnpm install --frozen-lockfile
pnpm --dir src-pwa install --frozen-lockfile
BRANCH=dev LAB_API_ORIGIN="$api_url" BACKEND_URL="$api_url/api" \
  MATOMO_HOST=http://localhost:9999 MATOMO_SITE_ID=1 pnpm build
node_modules/.bin/vite preview --outDir dist/spa --host "$LAB_HOST" \
  --port "$LAB_WEB_PORT" --strictPort >"$LAB_LOG_DIR/web.log" 2>&1 &
web_pid=$!
wait_for "$web_url/" "$LAB_LOG_DIR/web.log"

pids=("$server_pid" "$web_pid")
[[ -z $proxy_pid ]] || pids+=("$proxy_pid")
cat <<EOF
Lab ready:
  Web:       $web_url
  API:       $api_url
  API health: $api_url/api/v1/openapi.json
  Logs:      $LAB_LOG_DIR

Exact lab scopes:
  $LAB_HOST:$LAB_WEB_PORT
  $LAB_HOST:$LAB_API_PORT

Press Ctrl+C to stop the lab and delete only $LAB_COMPOSE_PROJECT volumes.
EOF
[[ $LAB_HOST == 127.0.0.1 ]] || echo "The API is reachable through the fixed lab proxy; database and Redis remain loopback-only."

while true; do
  for pid in "${pids[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "Lab process $pid exited unexpectedly; see $LAB_LOG_DIR" >&2
      exit 1
    fi
  done
  sleep 2
done

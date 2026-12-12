#!/usr/bin/env bash
# Runs the Vitest e2e tests of apps/server the same way as the server CI job.
# The script starts MariaDB and Redis from infra/test/compose.yml, builds the
# server, runs the tests, and stops the containers again. The database is in
# memory, so each run starts with an empty database.
#
#   scripts/server-test.sh                         # all tests
#   scripts/server-test.sh test/e2e/00-date-util   # arguments go to vitest
#
# Many test files use the users and data of earlier files, so a single file
# can fail alone. Run all tests for a full result.
#
# Environment:
#   TEST_DB_PORT, TEST_REDIS_PORT  host ports of the containers (33306, 63790)
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
compose=(docker compose -f "$root/infra/test/compose.yml")

# The tests read apps/server/env/ci.env. dotenv keeps variables that are
# already set, so these values win over the file.
export DB_PORT=${TEST_DB_PORT:-33306} REDIS_PORT=${TEST_REDIS_PORT:-63790}

# The tests start the compiled server on the port of env/ci.env.
server_url=http://localhost:8102
if curl -s -o /dev/null "$server_url"; then
  echo "Something already answers on $server_url. Stop it first." >&2
  exit 1
fi

cleanup() {
  "${compose[@]}" down --volumes >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Old containers keep the data of an earlier run. The tests in CI mode do not
# empty the tables, so they fail on old data.
echo "Start MariaDB and Redis"
cleanup
"${compose[@]}" up -d --wait

echo "Build the server"
cd "$root/apps/server"
pnpm install --frozen-lockfile
pnpm run build

echo "Run the server tests"
pnpm run ci:e2e "$@"

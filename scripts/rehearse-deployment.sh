#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: bash scripts/rehearse-deployment.sh <previous-commit> <candidate-commit>" >&2
  exit 2
fi

cd "$(git rev-parse --show-toplevel)"
workspace=$PWD
previous=$(git rev-parse --verify "$1^{commit}")
candidate=$(git rev-parse --verify "$2^{commit}")
scratch=$(mktemp -d)
compose=(docker compose -f "$workspace/compose.test.yml" --project-name "shaaj-deploy-$$")
api_pid=
worker_pid=

stop_release() {
  if [[ -n "$worker_pid" ]]; then
    kill "$worker_pid" 2>/dev/null || true
    wait "$worker_pid" 2>/dev/null || true
    worker_pid=
  fi
  if [[ -n "$api_pid" ]]; then
    kill "$api_pid" 2>/dev/null || true
    wait "$api_pid" 2>/dev/null || true
    api_pid=
  fi
}

cleanup() {
  local status=$?
  stop_release
  if [[ $status -ne 0 ]]; then
    tail -n 25 "$scratch/"*.log 2>/dev/null || true
  fi
  if ! "${compose[@]}" down --volumes; then
    status=1
  fi
  rm -rf -- "$scratch"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

build_release() {
  local revision=$1 target=$2
  mkdir -p "$target"
  git archive "$revision" | tar -xf - -C "$target"
  pnpm --dir "$target" install --frozen-lockfile --prod=false
  env -u DATABASE_URL pnpm --dir "$target/apps/api" generate
  pnpm --dir "$target/apps/api" build
  local artifact_digest
  artifact_digest=$(tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$target/apps/api" -cf - dist | sha256sum)
  echo "Built API and worker from $revision (dist SHA-256: ${artifact_digest%% *})"
}

build_release "$previous" "$scratch/previous"
build_release "$candidate" "$scratch/candidate"

"${compose[@]}" up --detach --wait --wait-timeout 60
postgres_address=$("${compose[@]}" port postgres 5432)
redis_address=$("${compose[@]}" port redis 6379)
database_url="postgresql://shaaj_test:shaaj_test@$postgres_address/shaaj_test"
redis_url="redis://$redis_address"
DATABASE_URL="$database_url" pnpm --dir "$scratch/previous/apps/api" exec prisma migrate deploy
port=$(node --input-type=module -e 'import {createServer} from "node:net"; const server = createServer(); server.listen(0, "127.0.0.1", () => { console.log(server.address().port); server.close(); });')
base="http://127.0.0.1:$port/api/v1"
probe_token="shaaj-local-deployment-rehearsal-token"
session_key="shaaj-local-deployment-rehearsal-session"
runtime=(env -i "PATH=$PATH" NODE_ENV=production "DATABASE_URL=$database_url" "PORT=$port"
  "READINESS_TOKEN=$probe_token" "JWT_ACCESS_SECRET=$session_key" WEB_ORIGIN=https://store.example.test ADMIN_ORIGIN=https://staff.example.test)

start_api() {
  local release=$1 cache=$2
  "${runtime[@]}" "REDIS_URL=$cache" node "$scratch/$release/apps/api/dist/server.js" > "$scratch/$release-api.log" 2>&1 &
  api_pid=$!
}

expect_readiness() {
  local expected=$1 status
  for _ in {1..30}; do
    kill -0 "$api_pid"
    status=$(curl --max-time 2 --silent --output /dev/null --write-out '%{http_code}' -H "Authorization: Bearer $probe_token" "$base/health/ready" || true)
    if [[ "$status" == "$expected" ]]; then
      return
    fi
    sleep 0.2
  done
  echo "Expected readiness $expected, received $status" >&2
  exit 1
}

start_worker() {
  local release=$1
  "${runtime[@]}" node "$scratch/$release/apps/api/dist/bootstrap/worker.setup.js" > "$scratch/$release-worker.log" 2>&1 &
  worker_pid=$!
  sleep 0.5
  kill -0 "$worker_pid"
}

query_db() {
  "${compose[@]}" exec -T postgres psql --username shaaj_test --dbname shaaj_test --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --command "$1"
}

start_api previous "$redis_url"
expect_readiness 200
start_worker previous
query_db "INSERT INTO orders (id, number, status) VALUES (gen_random_uuid(), 'REHEARSAL-ORDER', 'confirmed')"
stop_release

DATABASE_URL="$database_url" pnpm --dir "$scratch/candidate/apps/api" exec prisma migrate deploy
start_api candidate "$redis_url"
expect_readiness 200
start_worker candidate
stop_release

start_api candidate ""
expect_readiness 503
stop_release

start_api previous "$redis_url"
expect_readiness 200
start_worker previous
[[ $(query_db "SELECT COUNT(*) FROM orders WHERE number = 'REHEARSAL-ORDER' AND status = 'confirmed'") == 1 ]]
echo "Deployment ready, failed readiness rejected, previous API and worker restored, and fixture state preserved."

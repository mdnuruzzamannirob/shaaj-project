#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
compose=(docker compose -f compose.test.yml --project-name "shaaj-test-$$")

cleanup() {
  local status=$?
  if ! "${compose[@]}" down --volumes; then
    echo "Failed to remove the temporary Compose project." >&2
    if (( status == 0 )); then
      exit 1
    fi
  fi
  return "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

"${compose[@]}" up --detach --wait --wait-timeout 60
postgres_address=$("${compose[@]}" port postgres 5432)
redis_address=$("${compose[@]}" port redis 6379)

export TEST_DATABASE_URL="postgresql://shaaj_test:shaaj_test@${postgres_address}/shaaj_test"
export TEST_REDIS_URL="redis://${redis_address}"
pnpm --filter @shaaj/api generate
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @shaaj/api exec prisma migrate deploy
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @shaaj/api exec prisma migrate diff --from-config-datasource --to-schema prisma --exit-code
pnpm --filter @shaaj/api test:integration

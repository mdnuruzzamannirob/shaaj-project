#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 || ($# -eq 1 && $1 != "--restore-rehearsal") ]]; then
  echo "Usage: bash scripts/test-integration.sh [--restore-rehearsal]" >&2
  exit 2
fi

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

if [[ ${1:-} == "--restore-rehearsal" ]]; then
  SHAAJ_REHEARSAL_PHASE=prepare pnpm --filter @shaaj/api exec node --test test/integration/backup-restore.integration-spec.ts
  restore_started=$SECONDS
  "${compose[@]}" exec -T postgres pg_dump --username shaaj_test --format custom --file /tmp/rehearsal.dump shaaj_test
  "${compose[@]}" exec -T postgres createdb --username shaaj_test shaaj_restore_rehearsal
  "${compose[@]}" exec -T postgres pg_restore --username shaaj_test --exit-on-error --single-transaction --dbname shaaj_restore_rehearsal /tmp/rehearsal.dump

  table_digest() {
    "${compose[@]}" exec -T postgres psql --username shaaj_test --dbname "$1" --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --command "SELECT count(*) || ':' || encode(sha256(convert_to(coalesce(string_agg(to_jsonb(row_data)::text, chr(10) ORDER BY id), ''), 'UTF8')), 'hex') FROM $2 AS row_data"
  }

  for table in orders stock stock_lots supplier_entries supplier_payment_allocations financial_events payments outbox notifications; do
    source_digest=$(table_digest shaaj_test "$table")
    restore_digest=$(table_digest shaaj_restore_rehearsal "$table")
    if [[ "$source_digest" != "$restore_digest" || "$source_digest" == 0:* ]]; then
      echo "Restore reconciliation failed or has no fixture rows for $table" >&2
      exit 1
    fi
    echo "Restore reconciled $table (${source_digest%%:*} rows)"
  done

  TEST_DATABASE_URL="${TEST_DATABASE_URL%/*}/shaaj_restore_rehearsal" SHAAJ_REHEARSAL_PHASE=recover pnpm --filter @shaaj/api exec node --test test/integration/backup-restore.integration-spec.ts
  echo "Synthetic restore, reconciliation and queue recovery took $((SECONDS - restore_started)) seconds."
fi

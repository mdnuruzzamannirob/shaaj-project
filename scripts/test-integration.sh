#!/usr/bin/env bash
set -euo pipefail

mode=${1:-}
if [[ $# -gt 1 || ($mode != "" && $mode != "--restore-rehearsal" && $mode != "--encrypted-restore-rehearsal") ]]; then
  echo "Usage: bash scripts/test-integration.sh [--restore-rehearsal | --encrypted-restore-rehearsal]" >&2
  exit 2
fi

cd "$(dirname "${BASH_SOURCE[0]}")/.."
compose=(docker compose -f compose.test.yml --project-name "shaaj-test-$$")
restore_compose=("${compose[@]}")
restore_project_started=false
artifact_dir=

if [[ $mode == "--encrypted-restore-rehearsal" ]]; then
  command -v gpg >/dev/null
  command -v gpgconf >/dev/null
  command -v openssl >/dev/null
  command -v sha256sum >/dev/null
fi

cleanup() {
  local status=$?
  if [[ -n $artifact_dir ]]; then
    if ! gpgconf --homedir "$artifact_dir" --kill gpg-agent; then
      echo "Failed to stop the temporary encryption agent." >&2
      status=1
    fi
    if ! rm -rf -- "$artifact_dir"; then
      echo "Failed to remove the temporary encrypted artifact directory." >&2
      status=1
    fi
  fi
  if [[ $restore_project_started == true ]] && ! "${restore_compose[@]}" down --volumes; then
    echo "Failed to remove the temporary restore project." >&2
    status=1
  fi
  if ! "${compose[@]}" down --volumes; then
    echo "Failed to remove the temporary Compose project." >&2
    status=1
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
if [[ $mode == "--encrypted-restore-rehearsal" ]]; then
  pnpm --filter @shaaj/api test:integration test/integration/session-http.integration-spec.ts \
    test/integration/shipment-handover.integration-spec.ts test/integration/online-settlement.integration-spec.ts \
    test/integration/expenses.integration-spec.ts
else
  pnpm --filter @shaaj/api test:integration
fi

if [[ -n $mode ]]; then
  SHAAJ_REHEARSAL_PHASE=prepare pnpm --filter @shaaj/api exec node --test test/integration/backup-restore.integration-spec.ts
  restore_started=$SECONDS
  restore_address=$postgres_address
  if [[ $mode == "--encrypted-restore-rehearsal" ]]; then
    artifact_dir=$(mktemp -d)
    chmod 700 "$artifact_dir"
    archive="$artifact_dir/rehearsal.dump.gpg"
    manifest="$artifact_dir/rehearsal.sha256"
    passphrase=$(openssl rand -hex 32)
    gpg_cmd=(gpg --homedir "$artifact_dir" --no-options --batch --pinentry-mode loopback --no-symkey-cache --passphrase-fd 3)

    "${compose[@]}" exec -T postgres pg_dump --username shaaj_test --format custom shaaj_test \
      | "${gpg_cmd[@]}" --symmetric --cipher-algo AES256 --output "$archive" 3<<<"$passphrase"
    sha256sum "$archive" > "$manifest"
    sha256sum --check --status "$manifest"

    if "${gpg_cmd[@]}" --decrypt --output /dev/null "$archive" 3<<<"wrong-fixture-passphrase" 2>/dev/null; then
      echo "Encrypted backup accepted an incorrect passphrase." >&2
      exit 1
    fi
    head -c -1 "$archive" > "$artifact_dir/truncated.gpg"
    if "${gpg_cmd[@]}" --decrypt --output /dev/null "$artifact_dir/truncated.gpg" 3<<<"$passphrase" 2>/dev/null; then
      echo "Encrypted backup accepted a truncated artifact." >&2
      exit 1
    fi
    "${gpg_cmd[@]}" --decrypt --output /dev/null "$archive" 3<<<"$passphrase"
    echo "Encrypted artifact verified; wrong-passphrase and truncation checks passed."

    restore_compose=(docker compose -f compose.test.yml --project-name "shaaj-restore-$$")
    restore_project_started=true
    "${restore_compose[@]}" up --detach --wait --wait-timeout 60 postgres
    restore_address=$("${restore_compose[@]}" port postgres 5432)
    "${restore_compose[@]}" exec -T postgres createdb --username shaaj_test shaaj_restore_rehearsal
    "${gpg_cmd[@]}" --decrypt "$archive" 3<<<"$passphrase" \
      | "${restore_compose[@]}" exec -T postgres pg_restore --username shaaj_test --exit-on-error \
        --single-transaction --dbname shaaj_restore_rehearsal
    unset passphrase
  else
    "${compose[@]}" exec -T postgres pg_dump --username shaaj_test --format custom --file /tmp/rehearsal.dump shaaj_test
    "${compose[@]}" exec -T postgres createdb --username shaaj_test shaaj_restore_rehearsal
    "${compose[@]}" exec -T postgres pg_restore --username shaaj_test --exit-on-error --single-transaction --dbname shaaj_restore_rehearsal /tmp/rehearsal.dump
  fi

  table_digest() {
    local -n project=$1
    local database=$2
    local table=$3
    "${project[@]}" exec -T postgres psql --username shaaj_test --dbname "$database" --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --command "SELECT count(*) || ':' || encode(sha256(convert_to(coalesce(string_agg(to_jsonb(row_data)::text, chr(10) ORDER BY id), ''), 'UTF8')), 'hex') FROM $table AS row_data"
  }

  tables=(orders stock stock_lots supplier_entries supplier_payment_allocations financial_events payments outbox notifications)
  if [[ $mode == "--encrypted-restore-rehearsal" ]]; then
    tables+=(cost_issues expenses settlements cod_batches cod_batch_lines)
  fi
  for table in "${tables[@]}"; do
    source_digest=$(table_digest compose shaaj_test "$table")
    restore_digest=$(table_digest restore_compose shaaj_restore_rehearsal "$table")
    if [[ "$source_digest" != "$restore_digest" || "$source_digest" == 0:* ]]; then
      echo "Restore reconciliation failed or has no fixture rows for $table" >&2
      exit 1
    fi
    echo "Restore reconciled $table (${source_digest%%:*} rows)"
  done

  TEST_DATABASE_URL="postgresql://shaaj_test:shaaj_test@${restore_address}/shaaj_restore_rehearsal" SHAAJ_REHEARSAL_PHASE=recover pnpm --filter @shaaj/api exec node --test test/integration/backup-restore.integration-spec.ts
  echo "Synthetic restore, reconciliation and queue recovery took $((SECONDS - restore_started)) seconds."
fi

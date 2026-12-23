# 13. Deployment Guide

| Field        | Value      |
| ------------ | ---------- |
| Document ID  | DOC-13     |
| Phase        | Finish     |
| Owner        | Nirob      |
| Status       | Draft      |
| Version      | 1.0        |
| Created      | 2026-12-18 |
| Last updated | 2026-12-21 |

## 1. Environments

| Env        | URL                                 | Branch               | Auto-deploy?           | Gateway mode            |
| ---------- | ----------------------------------- | -------------------- | ---------------------- | ----------------------- |
| Local      | localhost ports 3000, 5173 and 4000 | Feature branch       | No                     | Stub or sandbox         |
| Staging    | Private origins pending             | main proposed        | After checks, proposed | Sandbox                 |
| Production | Domains pending                     | Reviewed release tag | Manual approval        | Live verified providers |

## 2. Hosting Map

| Part          | Platform              | Plan / Region | Notes                                   |
| ------------- | --------------------- | ------------- | --------------------------------------- |
| Store and API | Docker                | Pending       | TLS ingress and private service network |
| Admin         | Static assets         | Pending       | Route fallback to SPA entry             |
| Worker        | Node container        | Pending       | Same release as API                     |
| Database      | PostgreSQL            | Pending       | Private endpoint and backups            |
| Redis         | Private Redis service | Pending       | Separate queue keys from cache          |
| Media         | S3 or R2              | Pending       | Private writes and public renditions    |

The worker can optionally detect inactive carts when `CART_INACTIVITY_SECONDS` is set to an integer from 60 to 2,592,000. Missing or blank configuration disables detection; an invalid configured value fails startup. Each poll processes at most 25 new inactivity episodes and 25 expired guest carts. This option does not enable recovery messages. Set an approved production delay separately, and retain the reminder workflow disabled until its consent and frequency policies are implemented.

Pathao is sandbox-only and disabled by default. Set `PATHAO_SANDBOX_ENABLED=true`, `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `PATHAO_USERNAME`, `PATHAO_PASSWORD` and `PATHAO_WAREHOUSE_STORES` (a JSON object mapping local warehouse UUIDs to authorized integer store IDs). Invalid enabled configuration fails startup. Do not place credentials in tracked files or expose them to clients. Use an isolated fixture environment, configure matching pickup stores and verify destination IDs/weight before enabling booking. COD requires an exact whole-taka amount in one complete parcel; prepaid parcels request zero collection. Review uncertain attempts through merchant evidence and the server-verified reconciliation action; do not manually resubmit the create request.

Steadfast is disabled by default. Configure `STEADFAST_ENABLED=true`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` and `STEADFAST_WAREHOUSE_ID` only after confirming the merchant account's pickup location matches the indicated warehouse. Enabling the adapter sends real bookings to the merchant API. Store credentials in the API environment and use an explicitly authorized parcel for provider acceptance.

REDX is disabled by default and uses only the sandbox host. Set `REDX_SANDBOX_ENABLED=true`, `REDX_ACCESS_TOKEN` and `REDX_WAREHOUSE_STORES` (a JSON object mapping warehouse UUIDs to authorized sandbox pickup store IDs). Confirm the area, weight in grams and declared value against the merchant sandbox before provider acceptance.

### Customer return eligibility

Set `RETURN_WINDOW_DAYS` to the merchant’s configured period from 1 to 365 elapsed days. An unset value disables new self-service claims. Set `RETURN_EXCLUDED_VARIANT_IDS` to a comma-separated list of excluded variant UUIDs if applicable. The API validates configuration at startup. Claimable quantities require verified delivery dates in `shipments.delivered_at` or qualifying single-parcel legacy delivery evidence. Automatic delivery ingestion follows T-108.

Run `pnpm --filter @shaaj/api seed:returns` with `RETURNS_ROLE` configured for the intended staff role. Train authorized staff to verify the buyer through the recorded guest order phone and enter the service ticket reference. Keep contact proof in the support workflow.

Run `pnpm --filter @shaaj/api seed:refunds` with `REFUNDS_ROLE` configured for the intended finance role. Finance staff use their provider merchant console to execute the approved repayment and confirm the original capture, refund reference and amount before attaching evidence in SHAAJ.

Run `pnpm --filter @shaaj/api seed:reviews` with `REVIEWS_ROLE` configured for the intended moderation role.

Run `pnpm --filter @shaaj/api seed:analytics` with `ANALYTICS_ROLE` configured for the intended reporting role.

SMS delivery defaults off. Set `TWILIO_SMS_ENABLED=true` on the worker with the account SID, token and authorized E.164 sender. The worker records the provider submission reference and reported status. A timeout, malformed response or abandoned submission goes to review so a retry cannot cause a second SMS. Verify the authorized sender and an opted-in test recipient before live acceptance. [Twilio Message resource](https://www.twilio.com/docs/messaging/api/message-resource).

Order notices use the worker’s `SMTP_URL` and `MAIL_FROM` for email. The worker resolves the current verified email and preference before sending. Keep email, SMS and stock expiry loops independent. The worker retries explicitly rejected temporary submissions up to three attempts with 30- and 60-second backoff. Twilio HTTP 429 and explicit SMTP 4xx replies are retryable. Interrupted submissions or replies that leave acceptance uncertain require operator review. The worker rechecks preference and current contact before each attempt. [Twilio rate limits](https://www.twilio.com/docs/api/errors/20429), [Nodemailer error reference](https://nodemailer.com/errors).

Enable scheduled COD reconciliation on the worker with `COD_RECONCILIATION_ENABLED=true` after approving the courier statement workflow. Each poll processes up to four due statements. Unresolved batches retry after 15 minutes and stop scheduling after 12 automatic attempts. Operators can retry exhausted statements through the staff API. Statement list and detail show last attempt, next scheduled attempt and automatic attempt count.

### Privacy retention worker

The worker defaults to `PRIVACY_RETENTION_MODE=off`. In staging, first run `report-only` and record aggregate eligibility counts. Compare counts against the retention rules and open holds. Review database recovery readiness before selecting `apply`. Hosted rehearsal and production activation require the normal operator workflow.

The scheduled sweep runs at startup and hourly. In `apply`, it handles up to 100 items per category per sweep, with the database coordinating concurrent workers. Set `PRIVACY_RETENTION_HOLDS` to a comma-separated set of held categories. The accepted names are `tokens`, `refreshProofs`, `guestCarts`, `recoveryProofs` and `visits`. Pause any category that may contain evidence under a dispute, investigation or preservation hold, or switch the worker to `off` while reviewing an unknown scope. A hold covering a guest cart and its recovery record pauses both categories. Roll out updated hold settings to every worker before resuming cleanup. Each run logs only mode and counts.

The worker clears old account and recovery proofs, deletes unreferenced expired guest carts and their lines, clears the guest proof on referenced carts, and deletes old visits and their attribution links. Expired refresh-proof replay evidence stays available while its session is active. Review consent, audit, privacy requests, delivery contacts and support through their manual policies. To roll back the job, switch to `off`. Keep the additive guest-proof schema change after cleanup has run.

Run `pnpm --filter @shaaj/api seed:expenses` with `EXPENSE_EDITOR_ROLE` set to the designated operating expense editor role. The seed grants category and draft permissions. Assign read-only access separately as needed.

## 3. Pre-deploy Checklist

- [ ] Approve the release commit, test results and rollback image.
- [ ] Validate environment values, restrict allowed origins and disable debug output.
- [ ] Verify merchant mode, public callback URLs and staff access.
- [ ] Review migrations and confirm a recent restorable snapshot.
- [ ] Confirm production seeds exclude demonstration accounts.

## 4. Production Environment Variables

Use [`apps/api/.env.example`](../apps/api/.env.example) as the current list of API runtime keys. Set only the values required by deployed features, in the API runtime's secret manager; do not copy local credentials or expose secrets in client builds. Set `NODE_ENV=production`, public `WEB_ORIGIN` and `ADMIN_ORIGIN` values using HTTPS, and distinct production secrets for `JWT_ACCESS_SECRET`, `EMAIL_VERIFICATION_SECRET` and `READINESS_TOKEN` where readiness is enabled. Set `DATABASE_URL` and `REDIS_URL` to the production services.

Payment, courier, SMS, mail and S3 settings are conditional. Keep their enable flags false until production credentials, approved policy values and required public endpoints have been verified. bKash and SSLCommerz callbacks and redirects must use the exact public HTTPS URLs registered with the merchant provider. Do not enable checkout quoting until the approved tax rate, rounding rule and COD maximum are present; do not enable retention apply mode without an approved retention policy. The API environment guide explains how to collect local values; production values must come from the corresponding infrastructure or provider owner.

## 5. Deploy Steps

1. Build the tagged API, worker and clients in CI. Record the image digests and the previous release.
2. Deploy to staging, run migrations against isolated data and complete the checks below in sandbox.
3. Approve the backup and pause incompatible writes. Run `pnpm --dir apps/api exec prisma migrate deploy` once from the release environment.
4. Start the API and check /api/v1/health/ready internally. Start workers and confirm a single scheduler owns recurring jobs.
5. Publish the staff and store builds against the same contract. Shift traffic gradually and record the result.

## 6. Domain & HTTPS

Assign separate store, staff and API hosts. Validate certificates and HTTPS redirects. Use public HTTPS for /api/v1/payments/{provider}/callback and /api/v1/shipping/{carrier}/callback. Configure store success and failure paths /{locale}/payment/success and /{locale}/payment/failed. Cancellation returns to /{locale}/checkout. Verify actual domain ownership before onboarding.

## 7. Post-deploy Smoke Test

- [ ] Load both locales, register, verify email and sign in.
- [ ] Add a priced variant and check totals, stock and delivery.
- [ ] Complete an authorized payment smoke test and verify the order timeline and receipt email.
- [ ] Sign in as staff, check limited access and reconcile the test order.

## 8. Monitoring & Logs

| What                                 | Tool                                    | Alert to            |
| ------------------------------------ | --------------------------------------- | ------------------- |
| Availability and latency             | Terminus and ingress logs               | Release operator    |
| Browser failures                     | Sentry                                  | Frontend maintainer |
| Unsent jobs and callback conflicts   | BullMQ status and Pino                  | API maintainer      |
| Unmatched receipts                   | COD batch and settlement report         | Finance reviewer    |
| Backup failure or stale verification | Backup run metadata and operator alerts | Release operator    |
| Financial posting mismatch           | Source-event reconciliation report      | Finance reviewer    |
| Retention and recovery job failures  | BullMQ and redacted logs                | API maintainer      |

## 9. Rollback Plan

Stop rollout on readiness failure, broken checkout or payment discrepancies. Disable affected mutations and pause workers. Route traffic to the last compatible image. If a schema change prevents rollback, keep writes closed and apply a reviewed forward fix or restore into isolation. Reconcile gateway and courier receipts before replaying work.

### Local deployment and rollback rehearsal

Run `bash scripts/rehearse-deployment.sh <previous-commit> <candidate-commit>` on Linux with Docker Compose, the repository's pnpm toolchain, and curl. The harness exports both committed revisions to temporary directories, installs frozen dependencies, builds and fingerprints the API and worker artifacts, and applies migrations to disposable PostgreSQL. It runs readiness probes and rolls back the API and worker to the previous build after simulating missing Redis configuration. The final check verifies that the fixture order survived the rollout and rollback. The rehearsal uses synthetic data and provider integrations are disabled.

On 2026-12-22, the local rehearsal passed with Node 26.13.1, previous revision `b740013` and candidate `8839f12`. Both used the same migration set. The candidate reported readiness 200 with PostgreSQL and Redis, 503 with Redis configuration omitted, and the previous build returned to readiness 200 with the fixture order preserved. Hosted routing, image deployment and rollback across different migration sets require staging evidence.

## 10. Backup & Recovery

Proposed nightly encrypted database backups and pre-migration snapshots. Confirm point-in-time recovery, object versioning and retention with the hosting provider. Restore into an isolated environment, compare order amounts, stock balances and outstanding callbacks, then record recovery time. A synthetic rehearsal is available through the integration harness below. The [PostgreSQL backup guidance](https://www.postgresql.org/docs/current/backup.html) informs the procedure. Back up database and media references/versioned objects separately. Keep backup credentials out of the API process, record checksum and completion evidence, restore into an isolated instance with notifications and provider adapters disabled, compare supplier entries, inventory cost lots, expense postings and settlement matches, then reconcile events externally before reopening. Proposed targets: RPO 24 hours and RTO 4 hours, pending business and host validation. The staff backup page shows run metadata only.

Run `pnpm test:integration --restore-rehearsal` to populate a disposable PostgreSQL fixture database, take a custom-format dump and restore it into a fresh database in the same temporary Compose project. The harness compares nonempty source and restore tables by row count and a fingerprint over full rows. The notification processor runs against the restored database with an in-process transport. A pending notice is submitted once under concurrent workers, a stale send is held for review, and a pending outbox record remains available for reconciliation. The harness tears down the temporary project. Hosted artifact storage, host recovery, external provider reconciliation and measured release RPO/RTO require their environment rehearsals.

### Encrypted backup rehearsal

Run `pnpm test:integration --encrypted-restore-rehearsal` on the operator machine with Docker Compose, GnuPG, OpenSSL and GNU coreutils. The command seeds synthetic data, streams the custom PostgreSQL archive directly into GnuPG, and writes an encrypted file and checksum to a private temporary directory. It uses a fresh fixture passphrase, verifies the ciphertext checksum, checks that the wrong passphrase and a truncated archive are rejected, and authenticates the complete artifact before piping it into a separate disposable PostgreSQL instance.

The restore runs in a single transaction. The harness compares row counts and full-row fingerprints for inventory, FIFO issues, supplier balances and allocations, expenses, orders, payments, settlements, courier statement headers and lines, financial postings and delivery queues. Recovery code uses an in-process transport. Both disposable projects and the temporary encryption directory are removed at exit. [GnuPG operational commands](https://www.gnupg.org/documentation/manuals/gnupg/Operational-GPG-Commands.html) · [PostgreSQL restore options](https://www.postgresql.org/docs/current/app-pgrestore.html)

The 2026-12-22 synthetic rehearsal reconciled 14 nonempty tables and completed the encrypted restore and queue checks in 9 seconds. Use that measurement for this fixture only.

For a hosted drill, store artifacts in restricted, versioned backup storage. Use the approved operator-managed key or provider encryption and record the checksum through a trusted metadata channel. Authenticate and verify the artifact before restoring it into an isolated target with live transports disabled. Record the source snapshot time and elapsed restore and reconciliation times without copying credentials or raw dumps into application logs.

## 11. Release Log

| Date | Version    | Deployed by | Notes                  |
| ---- | ---------- | ----------- | ---------------------- |
| —    | Unreleased | —           | No deployment recorded |

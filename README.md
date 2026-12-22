# SHAAJ Extended · Express

A bilingual online apparel store and staff workspace for an inventory-led brand in Bangladesh.

[API documentation](docs/07_api_documentation.md) · [Design documents](docs/00_INDEX.md)

The workspace has development scripts for the Express API, Next.js storefront and Vite admin. The API implements customer sessions, catalog, procurement and inventory, cart and checkout, and COD order placement. The [roadmap](docs/10_task_board_roadmap.md) tracks remaining backend and storefront work.

## Features

- Shop by collection, size and color, then pay online or on delivery.
- Receive purchases, move warehouse stock and reserve units during checkout.
- Track deliveries, manage returns and reconcile courier COD statements.
- Inspect received stock, manage supplier liabilities and purchase returns, and report operating profit.
- Record expenses, recover consented carts, review risk, answer support requests and manage personal data requests.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js storefront and React/Vite admin |
| Backend | Express.js on Node.js and TypeScript |
| Database | PostgreSQL, Prisma, Redis |
| Payment | COD, bKash, SSLCommerz |
| Hosting | Container deployment, host pending |

## Architecture

[System architecture](docs/08_system_architecture.md) describes the modular API, worker and external providers.

## Getting Started

### Prerequisites

Private repository access, Node.js 24.24.0 (see `.node-version`) and pnpm 12.28.0. Corepack can select the pnpm version from the root package manifest.

### Installation

From the repository root:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

The API defaults to port 4000, the storefront to 3000 and the admin to 5173. The dev servers can start with the scaffold. Rendering storefront routes and producing application builds require the corresponding frontend implementation.

To build and check the API scaffold:

```bash
corepack pnpm exec turbo run build lint typecheck test --filter=@shaaj/api
```

### Registration API

Set `DATABASE_URL` in `apps/api/.env` to a local development PostgreSQL database, then apply the migration with `corepack pnpm --filter @shaaj/api exec prisma migrate deploy`. Restart the API after changing its environment. Registration creates a pending customer account with a required Bangladesh mobile number. Set `EMAIL_VERIFICATION_SECRET` to at least 32 random bytes to issue verification proofs. Also set `SMTP_URL`, `MAIL_FROM` and `WEB_ORIGIN` to attempt delivery. Keep the verification secret stable while proofs and undelivered events are pending. The link includes a single-use proof in its fragment, which the storefront will submit to the API. Local integration tests capture verification and recovery email on a loopback SMTP server. Registration uses the verification sender. The recovery renderer is available to the password recovery flow.

### Customer and staff sessions

Set `JWT_ACCESS_SECRET` to at least 32 random bytes and configure distinct `WEB_ORIGIN` and `ADMIN_ORIGIN` values. The browser fetches `GET /api/v1/auth/csrf` with credentials from its configured origin and sends the returned proof in `X-CSRF-Token` on login, refresh and logout. Fetch a fresh CSRF proof after login and refresh.

For a new staff account, generate the Prisma client, apply the migrations, export `BOOTSTRAP_STAFF_EMAIL`, `BOOTSTRAP_STAFF_NAME` and `BOOTSTRAP_STAFF_PASSWORD`, then run `corepack pnpm --filter @shaaj/api bootstrap:staff` against the intended database. This creates an active staff account with an `Administrator` grant for the staff role editor. Role and permission changes require `roles.assign`, the endpoint permission and an `Idempotency-Key`. The actor can delegate only permissions they already hold. An active administrator must retain `roles.update`, `roles.assign` and `users.update` through their combined roles.

### Store settings

Run `corepack pnpm --filter @shaaj/api seed:settings` with `SETTINGS_OPERATOR_ROLE` set to an existing operator role and `DATABASE_URL` pointing at the intended database. This grants that role the settings permissions and revokes its current sessions.

The public settings endpoint exposes published store name, support contact and policy content. Notification defaults are protected settings. Keep credentials in the application environment or deployment secret store.

### Audit history

Run `corepack pnpm --filter @shaaj/api seed:audit` with `AUDIT_READER_ROLE` set to an existing role and `DATABASE_URL` pointing at the intended database. The grant allows that role to list and inspect staff audit history after reauthentication. Role, staff access and setting changes record the actor, action, target and timestamp in the same transaction as the write.

### Health probes

Use `GET /api/v1/health` for process liveness. Configure `DATABASE_URL`, `REDIS_URL` and a private `READINESS_TOKEN` of at least 32 bytes for the internal readiness monitor. Send the token in the Authorization bearer header to `GET /api/v1/health/ready`. The readiness response omits dependency addresses and failure details.

### API logs

The API writes structured Pino logs to stdout. Each response supplies a server-generated `X-Request-Id`. Request events contain method, route template when available, status and duration. They omit URL values, query strings, credentials, headers, bodies and exception details. Set `LOG_LEVEL` in the API environment to control verbosity.

### Privacy preferences

Publish an approved bilingual `privacy-policy` setting with a unique `version` to make privacy preferences available. Customers can grant or withdraw cart recovery consent for the current version. New versions start with the optional purpose disabled, and earlier decisions remain in the history. The repository seeds no live privacy policy or consent.

### Backup run metadata

Grant `backup.read` to an existing operations role by running `corepack pnpm --filter @shaaj/api seed:backup` with `BACKUP_READER_ROLE` and `DATABASE_URL` set. The staff endpoint lists backup and restore drill status. Artifact references, checksums and operator results remain internal. Backup execution and isolated restore jobs are tracked separately.

### Bangladesh address locations

After applying migrations, run `corepack pnpm --filter @shaaj/api seed:locations` with `DATABASE_URL` set. The command imports the verified [DGHS geocode snapshot v0.5.1](https://fhir.dghs.gov.bd/core/0.5.1/CodeSystem-bd-geocodes.html) published 20 December 2026 using its recorded SHA-256 hash. Pass a path to the same JSON snapshot as an argument to seed offline.

The snapshot contains 8 divisions, 64 districts and 595 upazila/thana codes. Districts are linked to divisions and upazila/thana codes are linked to districts. City corporation segments stay in the official codes. Address geography and courier delivery coverage use separate records.

### Catalog drafts

Grant catalog editor permissions to an existing role with `corepack pnpm --filter @shaaj/api seed:catalog` and `CATALOG_EDITOR_ROLE` set. Staff can create bilingual product drafts and category trees. Drafts accept category memberships and an optional size guide. A chart uses one unit and unique size rows with positive measurements. Editors configure size and color choices before creating variants. The API generates a unique SKU when omitted on creation and preserves the current SKU on edit unless a replacement is supplied. Publish a draft with at least one validated image and one active SKU with a stored price. The bulk product endpoint updates featured flags atomically.

### Catalog media

Configure `S3_BUCKET` and `S3_PUBLIC_BASE_URL` for WebP renditions. The API uses the AWS credential chain or the S3-compatible endpoint and credentials supplied in the environment. Grant the catalog editor role permission to upload. The API accepts JPEG, PNG and WebP data URLs up to 5 MiB and writes metadata after both renditions are stored.

### Supplier procurement

After applying migrations, grant supplier and purchase history permissions to an existing procurement role with `corepack pnpm --filter @shaaj/api seed:procurement`. Set `DATABASE_URL` and `PROCUREMENT_OPERATOR_ROLE`. Staff can maintain contacts and view the supplier's purchase history after deactivation. They can create and revise purchase drafts with SKU quantities and unit costs in paisa.

### Supplier invoice matching

Grant an existing finance role invoice permissions with `corepack pnpm --filter @shaaj/api seed:supplier-payables`. Set `DATABASE_URL` and `SUPPLIER_PAYABLES_ROLE`. Match invoices to the same supplier's posted receipt liabilities in exact paisa. Each receipt may be linked once.

### Warehouse inventory

After applying migrations, run `corepack pnpm --filter @shaaj/api seed:inventory` with `DATABASE_URL` and `INVENTORY_OPERATOR_ROLE` set for an existing staff role. The inventory API reports sellable on-hand, reserved and available units. Staff can edit thresholds. Stock quantities change through their inventory workflows.

Grant inventory valuation access with `corepack pnpm --filter @shaaj/api seed:finance`, setting `DATABASE_URL` and `FINANCE_READER_ROLE` to an existing staff role. The finance endpoint reports receipt-lot cost by warehouse and condition, plus outstanding shipment cost attributed to its originating warehouse. Delivery and return lifecycle updates are planned separately.

Pathao sandbox booking/tracking is optional and requires explicit server credentials plus a warehouse-to-store mapping; see [deployment setup](docs/13_deployment_guide.md) and [retained sandbox evidence](docs/evidence/2026-12-21-pathao-sandbox.md). Booking uses frozen recipient/payment data, supports complete whole-taka COD parcels or prepaid zero-collection parcels, and preserves uncertain requests for independently verified reconciliation. Tracking observations do not perform delivery or finance transitions. Provider void and production merchant acceptance remain separate.

Grant shipment operations access with `corepack pnpm --filter @shaaj/api seed:fulfillment`, setting `DATABASE_URL` and `FULFILLMENT_ROLE`. After packing, staff can prepare Manual parcel references with explicit warehouse/line quantities and record evidenced handover. Plans cannot overlap held quantities. Handover posts original FIFO costs and stock changes once; multi-warehouse orders remain packed until every ordered unit is issued. Prepared Manual plans can be cancelled before handover. Pathao sandbox booking/tracking is available through the optional integration; other carriers and delivered finance posting remain separate.

Set `CART_INACTIVITY_SECONDS` in the worker environment to enable bounded inactive-cart detection (60–2,592,000 seconds); leave it blank to disable. The worker records one episode per activity period and tracks edits, merges, checkout conversion and guest expiry. Grant a staff read role with `corepack pnpm --filter @shaaj/api seed:cart-recovery`, setting `DATABASE_URL` and `CART_RECOVERY_READER_ROLE`. The API omits contact details and ownership/recovery proofs. For recovery reminders, grant `cart.recovery.send` using `corepack pnpm --filter @shaaj/api seed:cart-reminder` with `DATABASE_URL` and `CART_RECOVERY_SENDER_ROLE`. Use 86,400 seconds for recovery monitoring. Eligible customers need a verified email, a nonempty open cart, email enabled and opt-in to the currently published privacy policy. The API allows one reminder per episode and one queue entry per customer in seven days. The worker rechecks consent and cart status before sending. The email link expires in 24 hours and contains a token in the URL fragment. Keep `CART_RECOVERY_EMAIL_ENABLED=false` until recovery redemption and the storefront page are deployed. Enable delivery with configured SMTP and an HTTPS `WEB_ORIGIN`.

Grant review access to an existing staff role with `corepack pnpm --filter @shaaj/api seed:risk-review`, setting `DATABASE_URL` and `RISK_REVIEW_ROLE`. The queue preserves assessment evidence and appends each manual decision. Packing requires the separate `orders.transition` grant, cleared or approved risk, a matching verified payment or COD collection due, and complete permanent stock holds. Rejected COD orders cancel atomically. Verified paid rejections keep stock and enter refund review for the later finance-approved cancellation flow; the review API does not issue refunds.

Grant risk-rule configuration access with `corepack pnpm --filter @shaaj/api seed:risk-rules`, setting `DATABASE_URL` and `RISK_RULES_ROLE` to an existing staff role. Rules start disabled and accept bounded COD return history, order total or unit thresholds. New versions preserve previous conditions. Placement stores its rule and signal snapshot atomically with the order; unknown history remains pending for manual review. COD history uses a verified account and final RTO events in a configurable window (90 days by default), without phone matching. Manual decisions and dispatch gating follow their roadmap tasks.

Grant payment operations access to an existing staff role with `corepack pnpm --filter @shaaj/api seed:payments`, setting `DATABASE_URL` and `PAYMENTS_ROLE`. This grants `payments.read` and `payments.reconcile` and revokes existing sessions for that role. Staff can inspect gateway attempts and COD due/void status and record a verified online payout reference, settled timestamp and exact gross/fee/net. Payout recording requires a paid, independently verified online payment and creates one immutable settlement with an audit record. It records operator-verified evidence; live payout acceptance, courier COD matching and fee posting remain separate.

Grant staff order detail and invoice access with `corepack pnpm --filter @shaaj/api seed:orders`. Set `DATABASE_URL` and `ORDERS_READER_ROLE` to the database and an existing staff role.

Grant staff order cancellation access with `corepack pnpm --filter @shaaj/api seed:order-transitions`. Set `DATABASE_URL` and `ORDERS_OPERATOR_ROLE` to the database and an existing staff role.

Grant delivery configuration access with `corepack pnpm --filter @shaaj/api seed:shipping`, setting `DATABASE_URL` and `SHIPPING_OPERATOR_ROLE` for an existing staff role. Staff can map locations to zones and configure delivery methods and fees. Public lookup requires an active location and resolves the nearest mapped ancestor; an inactive zone blocks delivery for its mapped area. Prices are in paisa. Configure actual coverage and prices before using this API for checkout.

Cart APIs issue a separate HttpOnly guest ownership cookie on first add and require customer-origin CSRF proof for writes. Cart reads show current prices and availability without creating reservations. Customer sign-in combines guest lines once, preserving and flagging quantities that need adjustment; the merge API supports idempotent retries.

### Checkout quotes

Set `CHECKOUT_TAX_RATE_BP` to the approved rate in basis points (including an explicit zero when applicable), `CHECKOUT_TAX_ROUNDING` to `down` or `half-up`, and `CHECKOUT_COD_MAX_PAISA` to the approved positive COD maximum in paisa. Without valid policy settings, quote requests return 503. `CHECKOUT_QUOTE_SECONDS` defaults to 900 and accepts 1–3600 seconds. The quote endpoint checks the current cart and delivery method, returns the price breakdown and expiry, and leaves stock reservations and coupon redemption to order placement. Set `CHECKOUT_ALLOW_COUPON_ON_SALE=true` only when sale prices and coupons can be combined. By default, coupons apply to eligible regular-price lines. COD order placement revalidates the quote and writes the order, its snapshots, stock holds and any coupon use in one transaction. Confirmed COD reservations have no unpaid expiry. Risk status starts pending.

### Quality-control inspections

Grant an existing inspection role with `corepack pnpm --filter @shaaj/api seed:quality-control` and set `DATABASE_URL` and `QUALITY_CONTROL_ROLE`. Staff can claim and cancel quarantined units, complete a partial inspection and release accepted stock. Rejected units keep their original receipt cost in the damaged lot balance.

### Supplier return claims

Grant the review role with `corepack pnpm --filter @shaaj/api seed:purchase-returns`, with `DATABASE_URL` and `PURCHASE_RETURNS_ROLE` set. A request quotes credit from the original receipt lot. Approval claims units by condition, and cancellation releases the claim. Completing an approved return requires verified handover evidence, deducts the claimed stock and posts receipt-linked credits in one transaction.

### Damaged stock and disposal

Grant inventory supervisors disposal permissions with `corepack pnpm --filter @shaaj/api seed:inventory-supervisor`, with `DATABASE_URL` and `INVENTORY_SUPERVISOR_ROLE` set. Marking stock damaged preserves its original receipt cost. Disposal records one stock loss in paisa.

### Stock hold worker

Build the API, then run `corepack pnpm --filter @shaaj/api start:worker` with the API database connection. The separate process polls PostgreSQL every five seconds, releases due holds for pending orders and records expiration once. More than one worker can run against the database. Stock remains on hand until fulfillment.

Checkout integration in T-068 will set `STOCK_HOLD_SECONDS` to the configured positive number of seconds for an unpaid hold. The reservation service uses existing order lines and caller-supplied eligible warehouses inside the caller's order transaction. The worker reads the stored deadline.

### Integration tests

With a running Docker daemon and Docker Compose, run `corepack pnpm test:integration` from the repository root. The command starts temporary PostgreSQL 18 and Redis 8 containers on random loopback ports, runs the API integration suite, then removes the containers and their data. The suite uses synthetic fixtures and leaves the regular development environment available. Use `DOCKER_CONTEXT=default` for the system Docker daemon if Docker Desktop is selected and stopped.

### Environment Variables

Proposed configuration. Only the two public API base URLs belong in browser builds.

| Variable | Required | Description | Example (fake) |
| --- | --- | --- | --- |
| DATABASE_URL | Yes | API PostgreSQL connection | postgresql://localhost/shaaj |
| REDIS_URL | Yes | Cache and job broker | redis://localhost:6379 |
| JWT_ACCESS_SECRET | Yes | Access signing material | Locally generated |
| JWT_REFRESH_SECRET | Yes | Independent refresh proof | Different local secret |
| WEB_ORIGIN | Yes | Store origin | http://localhost:3000 |
| ADMIN_ORIGIN | Yes | Staff origin | http://localhost:5173 |
| NEXT_PUBLIC_API_URL | Yes | Store API base | http://localhost:4000/api/v1 |
| VITE_API_URL | Yes | Admin API base | http://localhost:4000/api/v1 |
| SMTP_URL | Email | Mail relay | smtp://localhost:1025 |
| PAYMENT_MODE | Yes | Provider environment | sandbox |
| BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD | bKash | Merchant authentication | Sandbox secret references |
| SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD | SSLCommerz | Store validation | Sandbox credentials |
| COURIER_CREDENTIALS | Courier | Server-only provider configuration | Sandbox secret reference |
| S3_ENDPOINT, S3_BUCKET | Media | Object store endpoint and bucket | Local test bucket |
| S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY | Key-based media access | Storage authorization | Local secret references |
| TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM | SMS | Message transport | Test sender references |
| SENTRY_DSN | Monitoring | Error destination | Test project reference |

### Demo Accounts / Test Data

| Role | Email | Password |
| --- | --- | --- |
| Customer | `buyer@example.com` | Generate locally |
| Admin | `operator@example.com` | Use private setup flow |

These are fixture identities. No accounts have been provisioned.

### Payment Sandbox Testing

Place a one-unit test order. Complete hosted payment with provider test data. Verify the amount through the API, replay the notification and confirm a single receipt. Exercise cancellation and late verification before enabling production.

## Scripts

Planned workspace commands.

| Command | What it does |
| --- | --- |
| pnpm dev | Start store, admin and API |
| pnpm lint | Check source conventions |
| pnpm typecheck | Validate TypeScript |
| pnpm test | Run Vitest suites |
| pnpm test:e2e | Exercise browser journeys |
| pnpm build | Build all applications |

## Project Structure

[Repository layout](docs/09_folder_structure.md) covers apps, shared packages and deployment files.

## Testing

Use the [test plan](docs/14_test_plan.md) for acceptance coverage and recorded results. The API integration suite runs against isolated PostgreSQL and Redis instances provisioned by the project test script.

Use Supertest against the Express app returned from app.ts; avoid binding server.ts for unit and HTTP integration tests.

## Deployment

Follow the [deployment guide](docs/13_deployment_guide.md) after staging verification.

## Roadmap

[Milestones and tasks](docs/10_task_board_roadmap.md) track development.

## Known Issues

Package scripts, sandbox access, hosting and production policies remain unverified. OpenAPI and Postman exports require implemented routes and schemas.

## Contributing

Internal changes go through a private pull request. Include linked requirements and test evidence.

## License

Private project. See [usage and third-party terms](docs/15_changelog_and_license.md).

## Author

Nirob · SHAAJ

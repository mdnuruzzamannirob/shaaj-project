# 16. Backend Delivery Audit

**Initial audit date** 2026-12-20

**Delivery evidence updated** 2026-12-21

**Scope** Setup and delivered backend work through the T-081 backend implementation, with live-provider, UI and paid-cancellation gates identified separately.

## Architecture baseline

The initial scaffold commit, `c52fbba`, defines the modular Express API in [DOC-08](08_system_architecture.md#2-components) and [DOC-09](09_folder_structure.md#2-folder-responsibilities). The HTTP entry points now register module routers, which delegate to controllers. Schema files validate requests, services own rules and transaction boundaries, repositories own query and persistence operations, and provider adapters remain behind their domain boundaries.

The [API boundary test](../apps/api/test/module-boundaries.test.ts) checks resource handler registration and direct database member access in HTTP layers. The architecture refactor preserved the 150 existing resource method/path registrations. This audit adds account preflight handling and a sales-ranked option on the existing search endpoint.

## Task evidence

The table records implementation and representative verification for each delivered task or backend slice. HTTP evidence comes from the [session HTTP integration suite](../apps/api/test/integration/session-http.integration-spec.ts) unless a different suite is linked. Read the [test plan](14_test_plan.md) for release acceptance. A test on isolated infrastructure does not establish live provider or frontend acceptance.

| Task | Implementation reviewed | Verification and remaining scope |
| --- | --- | --- |
| T-001 | Workspace manifests, Turbo graph and API scripts | Frozen installation and the API pipeline execute from the workspace root. Frontend scaffold delivery is tracked separately. |
| T-002 | Pinned Node and pnpm and the [CI workflow](../.github/workflows/ci.yml) | CI checks the API, runs the isolated integration suite and compares applied migrations with the Prisma schema. |
| T-003 | [Compose fixtures](../compose.test.yml) and [test lifecycle](../scripts/test-integration.sh) | Temporary PostgreSQL and Redis start on loopback ports, apply migrations, serve fixtures and are removed. |
| T-004 | [Registration service](../apps/api/src/modules/auth/auth.service.ts) and user uniqueness | [Registration integration](../apps/api/test/integration/registration.integration-spec.ts) covers concurrent normalization, duplicates and invalid payloads. Browser-origin regression coverage added. |
| T-005 | [Verification and resend](../apps/api/src/modules/auth/services/email-verification.service.ts) | [Verification integration](../apps/api/test/integration/email-verification.integration-spec.ts) covers proof replacement, expiry, one-time use and delivery failure. Browser preflight added. |
| T-007 | [Session rotation and revocation](../apps/api/src/modules/auth/services/session.service.ts) | [Session integration](../apps/api/test/integration/session.integration-spec.ts) covers refresh reuse, expiry and logout. HTTP tests verify scoped cookies and CSRF. |
| T-009 | [Staff access service](../apps/api/src/modules/roles/roles.service.ts) | HTTP checks cover delegated grants, replay and concurrent last-administrator protection. Staff UI pending. |
| T-010 | [Staff role and session integration](../apps/api/test/integration/session-http.integration-spec.ts) | Role edits invalidate affected sessions and leave unrelated ones usable. |
| T-011 | [Settings service](../apps/api/src/modules/settings/settings.service.ts) | HTTP checks cover the public allowlist, private settings and permission-scoped writes. |
| T-012 | [Staff audit service](../apps/api/src/modules/audit/audit.service.ts) | HTTP checks cover actor and target metadata and restricted access. Mutation tests cover transactional auditing. |
| T-013 | [Health router](../apps/api/src/modules/health/health.routes.ts) and dependency indicators | [Health integration](../apps/api/test/integration/health.integration-spec.ts) checks liveness, protected readiness and dependency failure responses. |
| T-014 | [Request logger](../apps/api/src/common/middleware/request-logger.middleware.ts) | [Logging tests](../apps/api/test/request-logging.test.ts) cover request IDs and redacted structured output. |
| T-015 | [Account outbox](../apps/api/src/infrastructure/outbox/outbox.service.ts) and account transactions | Registration and email verification persist account events. Verification tests preserve an unsent event on SMTP error. General outbox replay remains future work. |
| T-016 | [Account mailer](../apps/api/src/infrastructure/mail/mail.service.ts) | [Local SMTP integration](../apps/api/test/integration/mail.integration-spec.ts) verifies rendered verification and recovery templates. Recovery endpoints and live provider readiness remain separate. |
| T-017 | [Versioned consent service](../apps/api/src/modules/privacy/services/consent.service.ts) | HTTP checks cover the published version, withdrawal and replay. |
| T-018 | [Backup metadata repository](../apps/api/src/infrastructure/backup/backup-run.repository.ts) | HTTP checks cover explicit permission, filtering and response redaction. Added the original scaffold's filter schema and response DTO. Backup execution and restore remain separate. |
| T-019 | [Customer profile](../apps/api/src/modules/customers/customers.controller.ts), session profile and staff grants | HTTP checks cover customer and staff session isolation. Views pending. |
| T-020 | [Location seed](../apps/api/prisma/seeds/locations.seed.ts) and hierarchy constraints | [Location integration](../apps/api/test/integration/locations.integration-spec.ts) checks parents and repeatability. The released DGHS v0.5.1 snapshot is pinned by digest. |
| T-021 | [Address service](../apps/api/src/modules/addresses/addresses.service.ts) | HTTP checks cover ownership and atomic default switching by address kind. Editor UI pending. |
| T-022 | [Product write service](../apps/api/src/modules/products/products.service.ts) and category commands | HTTP checks cover draft writes, category membership, invalid relations and cycle rejection. |
| T-023 | [Size guide schemas and services](../apps/api/src/modules/size-guides) | HTTP checks cover valid measurements, draft linkage and edits. Editor UI pending. |
| T-024 | [Variant service](../apps/api/src/modules/variants/variants.service.ts) | HTTP checks cover canonical attributes, combinations and unique generated SKUs. |
| T-025 | [Collections service](../apps/api/src/modules/collections/collections.service.ts) | HTTP checks cover visibility windows, membership and featured ordering. |
| T-026 | [Publication rules](../apps/api/src/modules/products/services/publication.service.ts) and [catalog writer](../apps/api/src/modules/catalog/catalog-write.service.ts) | HTTP checks cover image and price prerequisites, bulk edits, replay and per-product audit records. |
| T-027 | [Products controller](../apps/api/src/modules/products/controllers/products.controller.ts) and public projections | HTTP checks cover localized names and product details, prices, variants and visible related products. Storefront rendering pending. |
| T-028 | [Media service](../apps/api/src/modules/media/media.service.ts) | HTTP checks use test storage for image validation, WebP renditions and partial upload failure. Configured provider acceptance remains separate. |
| T-029 | [Banner service](../apps/api/src/modules/banners/banners.service.ts) and gallery ordering | HTTP checks cover stable gallery positions and safe scheduled banner targets. |
| T-030 | [Lookbook service](../apps/api/src/modules/lookbooks/lookbooks.service.ts) | HTTP checks cover product/media linkage and filter inaccessible looks from public responses. |
| T-031 | [Pricing service](../apps/api/src/modules/pricing/pricing.service.ts) | HTTP checks cover sale windows and atomic batch writes. [Price tests](../apps/api/test/price-window.test.ts) verify time boundaries. |
| T-032 | [Coupon eligibility](../apps/api/src/modules/coupons/coupons.service.ts) and committed redemption ledger | [Unit tests](../apps/api/test/coupon-eligibility.test.ts) cover windows, subtotal and caps. Checkout tests cover usage and the final-use race. |
| T-033 | [Tax and campaign fixtures](../apps/api/test/tax-campaign.test.ts) | Exact paisa, window boundaries, allocation and rounding use explicit fixture rates. Production policy is configured separately. |
| T-034 | [Product name repository](../apps/api/src/modules/products/repositories/product-name.repository.ts) | HTTP checks cover English/Bangla matches, edited values and index selection. |
| T-035 | [Search repository](../apps/api/src/modules/search/search.repository.ts) | HTTP checks cover same-variant options and price, available stock and visible suggestions. |
| T-036 | [Search query](../apps/api/src/modules/search/schemas/search-products.schema.ts) and listing queries | HTTP checks cover current sale prices, arrival pagination and delivered-unit best sellers. Live sold-unit volume depends on fulfillment. |
| T-042 | [Supplier API](../apps/api/src/modules/suppliers/suppliers.routes.ts) and scoped purchase history | HTTP checks cover replay, permissions and retained history after deactivation. |
| T-043 | [Purchases service](../apps/api/src/modules/purchases/purchases.service.ts) | HTTP checks cover atomic draft line replacement and confirmed-order edit conflicts. |
| T-044 | [Purchase receiving](../apps/api/src/modules/purchases/purchase-receiving.service.ts) and confirmation | HTTP checks cover confirmation and rejection of excess receipts. |
| T-045 | [Warehouse and stock repositories](../apps/api/src/modules/inventory/repositories) | HTTP checks cover staff permissions, warehouse operations and available quantities. |
| T-046 | [Purchase receiving](../apps/api/src/modules/purchases/purchase-receiving.service.ts) | HTTP checks cover posting counted quantities to quarantine and deduplicating receipts. |
| T-047 | [Stock movements](../apps/api/src/modules/inventory/services/stock-movement.service.ts) | HTTP checks cover FIFO provenance, count evidence and protection of reserved balances. |
| T-048 | [Reservation service](../apps/api/src/modules/inventory/services/stock-reservation.service.ts) and expiry worker | [Reservation integration](../apps/api/test/integration/stock-reservation.integration-spec.ts) covers allocation, repeat expiry and confirmed-order protection. |
| T-049 | [Last-unit test](../apps/api/test/integration/stock-reservation.integration-spec.ts) and checkout transaction | Concurrent PostgreSQL service and HTTP requests commit only one order for the last unit. |
| T-050 | [Inventory threshold writes](../apps/api/src/modules/inventory/services/stock-threshold.service.ts) and alert queries | Staff inventory HTTP checks cover thresholds and alert visibility. |
| T-051 | [Payables service](../apps/api/src/modules/supplier-payables/services/supplier-payables.service.ts) | HTTP checks cover receipt liability and exact invoice matching without duplicate posting. |
| T-052 | [Supplier payment service](../apps/api/src/modules/supplier-payables/services/supplier-payment.service.ts) | HTTP checks cover verified payment, allocation limits and retry. The database drift check now agrees on the allocation index name. |
| T-053 | [Stock-lot repository](../apps/api/src/modules/inventory/repositories/stock-lot.repository.ts) and quarantine reads | Receipt and inspection HTTP checks expose per-lot evidence and quarantine quantities. |
| T-054 | [Inspection service](../apps/api/src/modules/quality-control/services/inspection.service.ts) | Concurrent claims and accepted/rejected counts are verified with PostgreSQL. |
| T-055 | [Damaged stock service](../apps/api/src/modules/inventory/services/damaged-stock.service.ts) | HTTP checks cover damaged movement, disposal cost and repeated submission. |
| T-056 | [Stock movement service](../apps/api/src/modules/inventory/services/stock-movement.service.ts) | Warehouse transfer HTTP checks preserve receipt-lot cost and provenance. |
| T-057 | [Supplier return service](../apps/api/src/modules/purchase-returns/services/purchase-returns.service.ts) | HTTP checks cover requests, approval, reserved conditions and cancellation. |
| T-058 | [Supplier return status service](../apps/api/src/modules/purchase-returns/services/purchase-return-status.service.ts) | HTTP checks cover completion evidence, atomic credit and repeated handover. |
| T-059 | [Shipment cost service](../apps/api/src/modules/finance/services/inventory-cost.service.ts) | PostgreSQL covers FIFO posting, original lot cost and replay. Carrier handover integration follows T-082. |
| T-060 | [Inventory valuation](../apps/api/src/modules/finance/services/inventory-valuation.service.ts) | [Valuation integration](../apps/api/test/integration/inventory-valuation.integration-spec.ts) covers warehouse, condition and outstanding shipment cost. |
| T-061 | [Shipping zone service](../apps/api/src/modules/shipping/services/shipping-zone.service.ts) | HTTP checks cover closest coverage, inactive zones, rate changes and address validation. Live rates require configuration. |
| T-062 | [Cart service](../apps/api/src/modules/cart/cart.service.ts) and guest ownership | HTTP checks cover isolated proofs, expiry, current pricing and item changes without reservations. |
| T-063 | [Cart merge](../apps/api/src/modules/cart/cart-merge.service.ts) | HTTP checks cover login merge, explicit retry, ownership, exactly-once totals and rollback if session creation fails. |
| T-064 | [Wishlist service](../apps/api/src/modules/wishlist/wishlist.service.ts) | HTTP checks cover ownership, visibility, stable paging and replay. Size selector UI pending. |
| T-065 | [Quote service](../apps/api/src/modules/checkout/services/checkout.service.ts) | HTTP checks verify basket, stock, approved policy configuration, owned addresses and the allowed delivery fee. Quote UI pending. |
| T-066 | [Quote totals](../apps/api/src/modules/pricing/quote-totals.service.ts) and coupon eligibility | HTTP checks cover allocation, expiry, caps and sale stacking configuration. Coupon entry and summary UI pending. |
| T-067 | [Quote freshness validation](../apps/api/src/modules/checkout/services/checkout.service.ts) | PostgreSQL tests cover changed prices and shipping fees, stock loss and expiry. HTTP order placement rejects a stale quote. |
| T-068 | [Order placement](../apps/api/src/modules/orders/services/order-placement.service.ts) | HTTP checks cover one COD order per quote, idempotent replay, immutable snapshots and competing submissions. Provider and risk-rule tasks remain separate. |
| T-069 | [Order history repository](../apps/api/src/modules/orders/repositories/order-history.repository.ts) and receipt authorization | HTTP checks cover guest proof scoping, legacy guest orders, receipt isolation and account history. |
| T-070 | [Invoice service](../apps/api/src/modules/orders/services/order-invoice.service.ts) and timestamped shopper and staff timelines | PostgreSQL HTTP checks cover customer and guest ownership, legacy guest proof, staff grants, frozen order snapshots, timeline ordering and ineligible orders. Storefront and admin rendering pending. |
| T-071 | [Order cancellation service](../apps/api/src/modules/orders/services/order-cancellation.service.ts) and inventory hold release | PostgreSQL HTTP checks cover shopper and staff authorization, concurrent same-key replay, coupon and stock release, and rejection after dispatch or while a booking is active. Cancellation UI, carrier void and payment/refund integration remain pending. |
| T-072 | [Payments repository](../apps/api/src/modules/payments/repositories/payments.repository.ts) and [COD migration](../apps/api/prisma/migrations/20261221013000_record_cod_collections/migration.sql) | PostgreSQL HTTP checks cover one pending collection after checkout replay, frozen amount, void on cancellation and preservation after a rejected cancellation. A pre-migration fixture verifies historical backfill and uniqueness. Verified collection and courier reconciliation remain pending. |
| T-073 | [bKash v2 adapter](../apps/api/src/integrations/payment/bkash/bkash.provider.ts) and [checkout initiation](../apps/api/src/modules/payments/services/payments.service.ts) | [Integration fixtures](../apps/api/test/integration/bkash-checkout.integration-spec.ts) cover a timed hold, owner and CSRF checks, the stored BDT amount, concurrent initiation, replay and mismatched amount. Provider sandbox acceptance requires runtime credentials and a callback URL. |
| T-074 | [bKash verification service](../apps/api/src/modules/payments/services/payment-verification.service.ts) | The controlled provider transport verifies callback proof, Execute timeout with Query fallback, exact amount checks, replay, order confirmation and continued reservation. Sandbox acceptance remains pending. |
| T-075 | [SSLCommerz v4 adapter](../apps/api/src/integrations/payment/sslcommerz/sslcommerz.provider.ts) | [Integration fixtures](../apps/api/test/integration/sslcommerz-checkout.integration-spec.ts) cover BDT amount, explicit billing fields, merchant reference, stored session key and same-key replay. Billing UI and provider acceptance remain pending. |
| T-076 | [Payment verification service](../apps/api/src/modules/payments/services/payment-verification.service.ts) | SSLCommerz fixtures verify server-side IPN validation, unrelated reference rejection, amount mismatch review, and high-risk captures retaining stock. Provider sandbox acceptance remains pending. |

| T-077 | [Payment callback repository](../apps/api/src/modules/payments/repositories/payment-transactions.repository.ts) and [callback integration](../apps/api/test/integration/payment-webhook.integration-spec.ts) | Mounted HTTP tests with PostgreSQL cover concurrent replay, legacy orders without quotes, reused provider transaction references, late verified captures, expiry races and unavailable-verification retry for both gateways. Provider acceptance remains pending. |

| T-078 | [Online payout service](../apps/api/src/modules/payments/services/payment-reconciliation.service.ts) and [settlement HTTP integration](../apps/api/test/integration/online-settlement.integration-spec.ts) | PostgreSQL covers scoped staff access, CSRF, arithmetic, verified payment eligibility, concurrent retry, exact large amounts, atomic audit and collection timestamps, and COD read status. Operators record verified external payout evidence; live provider payouts, UI, delivered COD statement matching and fee posting remain separate. |

| T-079 | [Risk assessment service](../apps/api/src/modules/fraud-prevention/services/order-risk.service.ts), [rule HTTP integration](../apps/api/test/integration/fraud-prevention.integration-spec.ts) and [policy tests](../apps/api/test/order-risk.test.ts) | Version creation, concurrent replay, immutable assessments, activation, bounded signals, verified-account COD history, guest fallback, permission revocation and checkout assessment are covered. Rules default disabled. Manual decisions and fulfillment gates follow T-080/T-082. |

| T-080 | [Risk decisions](../apps/api/src/modules/fraud-prevention/services/risk-review.service.ts), [packing service](../apps/api/src/modules/orders/services/order-fulfillment.service.ts) and [review HTTP integration](../apps/api/test/integration/risk-review.integration-spec.ts) | Covers reviewer grants, append-only evidence, concurrent retry, packing gate, payment/hold checks, COD cancellation, paid rejection with retained hold and refund-review evidence, carrier booking conflicts and repeatable legacy backfill. Review UI, handover and finance-approved paid cancellation remain separate. |

| T-081 | [Inactive-cart processor](../apps/api/src/modules/cart/processors/abandoned-cart.processor.ts), [repository](../apps/api/src/modules/cart/repositories/abandoned-cart.repository.ts) and [integration](../apps/api/test/integration/abandoned-cart.integration-spec.ts) | Covers configurable cutoff, concurrent detection, guest expiry, exclusion of recent/empty/converted carts, once-per-activity episodes, transactional edit/merge/checkout closure, rollback and staff response redaction. Detection defaults off. Reminder queueing/sending, recovery links, approved policy and UI remain separate. |

## Findings corrected in this audit

- Public catalog requests and account verification flows needed browser CORS handling. Registration, verification and resend now answer configured storefront preflights. Tests check both accepted and rejected origins.
- The DGHS default URL now points to the verified v0.5.1 release. The seed still accepts verified earlier offline data.
- A generated name for the supplier-payment allocation index differed from the applied migration. An additive rename preserves the constraint while aligning it with Prisma. The integration runner now checks migration drift directly.
- The backup-run filter and response mapper now use their scaffolded schema and DTO files. The search query uses its scaffolded validator. T-036's remaining popularity option now ranks by delivered quantity for matching variants.
- Failed Redis readiness probes now follow the API's generic error reporting without printing the dependency address.

- Payment callbacks now lock legacy orders without a quote as well as current checkout orders. Concurrent verified callbacks previously could create multiple confirmation events for a quote-less order.

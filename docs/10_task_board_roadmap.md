# 10. Task Board & Roadmap

| Field | Value |
| --- | --- |
| Document ID | DOC-10 |
| Phase | Build |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-21 |

## 1. Board Setup

Use the tables below as the [internal task board](#3-task-list). Proposed weekly review: Thursday. Move work through Backlog → To Do → In Progress → Review → Done. Dates depend on confirmed capacity. Implement procurement and inventory together in milestone 3. Establish cost identifiers before sales, then attach delivery, refund and expense events during milestone 5. Do not activate a provider or optional reminder before the associated controls are tested. Estimates cover the first implementation slice and require refinement before commitment.

## 2. Milestones

| ID | Milestone | Scope (feature IDs) | Target date | Status |
| --- | --- | --- | --- | --- |
| M-1 | Workspace, identity, consent and audit | F-01, F-02, F-16, F-18 | Pending | To Do |
| M-2 | Bilingual priced catalog | F-02, F-03, F-04, F-13, F-14, F-19 | Pending | To Do |
| M-3 | Procurement, quality, stock and supplier balance | F-05, F-06, F-20 | Pending | To Do |
| M-4 | Order, risk, checkout and collection | F-07, F-08, F-09, F-10, F-11 | Pending | To Do |
| M-5 | Fulfillment, after-sales, finance and release | F-02, F-07, F-09, F-10, F-11, F-12, F-15, F-16, F-17, F-18, F-20 | Pending | To Do |

## 3. Task List

| ID | Task | Milestone | Feature | Estimate | Due | Status |
| --- | --- | --- | --- | --- | --- | --- |
| T-001 | Bootstrap pnpm, Turbo and app scripts | M-1 | F-01 | 1–2 days | Pending | Review |
| T-002 | Pin the runtime and create CI checks | M-1 | F-01 | 1–2 days | Pending | Review |
| T-003 | Set up isolated DB, Redis and test fixtures | M-1 | F-01 | 1–2 days | Pending | Review |
| T-004 | Implement email registration and uniqueness | M-1 | F-01 | 1–2 days | Pending | Review |
| T-005 | Add one-time verification and resend | M-1 | F-01 | 1–2 days | Pending | Review |
| T-006 | Add customer and staff sign-in forms | M-1 | F-01 | 1–2 days | Pending | To Do |
| T-007 | Implement refresh rotation and revocation | M-1 | F-01 | 1–2 days | Pending | Review |
| T-008 | Build password recovery and change forms | M-1 | F-01 | 1–2 days | Pending | To Do |
| T-009 | Create staff role editor with last-admin protection | M-1 | F-01 | 1–2 days | Pending | Review (API) |
| T-010 | Test privilege changes and session revocation | M-1 | F-01 | 1–2 days | Pending | Review |
| T-011 | Set up private settings and public allowlist | M-1 | F-18 | 1–2 days | Pending | Review |
| T-012 | Record staff mutations with actor and target | M-1 | F-18 | 1–2 days | Pending | Review |
| T-013 | Expose liveness and internal readiness | M-1 | F-18 | 1–2 days | Pending | Review |
| T-014 | Wire request logging and error redaction | M-1 | F-18 | 1–2 days | Pending | Review |
| T-015 | Persist outbox events with account changes | M-1 | F-16 | 1–2 days | Pending | Review |
| T-016 | Render verification and recovery mail in local SMTP | M-1 | F-16 | 1–2 days | Pending | Review |
| T-017 | Record versioned privacy consent and current preference lookup | M-1 | F-02 | 1–2 days | Pending | Review |
| T-018 | Create restricted backup run metadata and operational access grant | M-1 | F-18 | 1–2 days | Pending | Review |
| T-019 | Add profile and staff lookup views | M-2 | F-02 | 1–2 days | Pending | Review (API) |
| T-020 | Seed delivery hierarchy and validate parents | M-2 | F-02 | 1–2 days | Pending | Done (isolated PostgreSQL import and repeat import of the checksum-pinned official snapshot verified; see [test instructions](../README.md#testing)) |
| T-021 | Implement address editor and default switching | M-2 | F-02 | 1–2 days | Pending | Review (API) |
| T-022 | Create product drafts and category relationships | M-2 | F-03 | 1–2 days | Pending | Review |
| T-023 | Build size chart editor | M-2 | F-03 | 1–2 days | Pending | Review (API) |
| T-024 | Validate variant combinations and generate SKU | M-2 | F-03 | 1–2 days | Pending | Review |
| T-025 | Add collections and featured ordering | M-2 | F-03 | 1–2 days | Pending | Review |
| T-026 | Build publication checks and bulk editing | M-2 | F-03 | 1–2 days | Pending | Review |
| T-027 | Display localized detail and related products | M-2 | F-03 | 1–2 days | Pending | Review (API) |
| T-028 | Validate images and generate renditions | M-2 | F-14 | 1–2 days | Pending | Review |
| T-029 | Add gallery ordering and banner targets | M-2 | F-14 | 1–2 days | Pending | Review |
| T-030 | Link outfits to visible products | M-2 | F-14 | 1–2 days | Pending | Review |
| T-031 | Edit SKU prices and sale windows | M-2 | F-13 | 1–2 days | Pending | Review |
| T-032 | Add coupon eligibility and cap checks | M-2 | F-13 | 1–2 days | Pending | Review (rules) |
| T-033 | Apply tax and campaign rules to test fixtures | M-2 | F-13 | 1–2 days | Pending | Review (fixtures) |
| T-034 | Index localized product names | M-2 | F-04 | 1–2 days | Pending | Review |
| T-035 | Implement variant-aware filters and suggestions | M-2 | F-04 | 1–2 days | Pending | Done ([#75](https://github.com/mdnuruzzamannirob/shaaj-project/pull/75) and [#80](https://github.com/mdnuruzzamannirob/shaaj-project/pull/80) for sellable availability) |
| T-036 | Add sale, arrival and popularity listings | M-2 | F-04 | 1–2 days | Pending | Done ([sale, arrivals and delivered-unit ranking](07_api_documentation.md#api-019)) |
| T-037 | Build locale routes and switchable themes | M-2 | F-19 | 1–2 days | Pending | To Do |
| T-038 | Publish policy and support pages | M-2 | F-19 | 1–2 days | Pending | To Do |
| T-039 | Generate public metadata and sitemap | M-2 | F-19 | 1–2 days | Pending | To Do |
| T-040 | Add staff route guards and fallback screens | M-2 | F-19 | 1–2 days | Pending | To Do |
| T-041 | Build consent preference page and current-policy validation | M-2 | F-02 | 1–2 days | Pending | To Do |
| T-042 | Create supplier records and history | M-3 | F-05 | 1–2 days | Pending | Done ([#77](https://github.com/mdnuruzzamannirob/shaaj-project/pull/77)) |
| T-043 | Create draft purchases with cost lines | M-3 | F-05 | 1–2 days | Pending | Done ([#78](https://github.com/mdnuruzzamannirob/shaaj-project/pull/78)) |
| T-044 | Confirm purchases and reject excess receipt quantities | M-3 | F-05 | 1–2 days | Pending | Done ([#79](https://github.com/mdnuruzzamannirob/shaaj-project/pull/79) confirmation, [#81](https://github.com/mdnuruzzamannirob/shaaj-project/pull/81) excess receipt guard) |
| T-045 | Create warehouses and sellable SKU balances | M-3 | F-06 | 1–2 days | Pending | Done ([#80](https://github.com/mdnuruzzamannirob/shaaj-project/pull/80)) |
| T-046 | Post counted receipts into quarantine | M-3 | F-06 | 1–2 days | Pending | Done ([#81](https://github.com/mdnuruzzamannirob/shaaj-project/pull/81)) |
| T-047 | Add cost-linked transfers and reasoned stock corrections | M-3 | F-06 | 1–2 days | Pending | Done ([#82](https://github.com/mdnuruzzamannirob/shaaj-project/pull/82)) |
| T-048 | Implement reservations and expiry worker | M-3 | F-06 | 1–2 days | Pending | Done ([#83](https://github.com/mdnuruzzamannirob/shaaj-project/pull/83) reservation service and worker, checkout wiring in T-068) |
| T-049 | Prove last-unit exclusion with concurrent requests | M-3 | F-06 | 1–2 days | Pending | Done ([#84](https://github.com/mdnuruzzamannirob/shaaj-project/pull/84) PostgreSQL race test, checkout HTTP coverage in T-068) |
| T-050 | Expose threshold alerts to staff | M-3 | F-06 | 1–2 days | Pending | Done ([#85](https://github.com/mdnuruzzamannirob/shaaj-project/pull/85) staff inventory API) |
| T-051 | Write receipt liability and match supplier invoices | M-3 | F-05 | 1–2 days | Pending | Done ([#81](https://github.com/mdnuruzzamannirob/shaaj-project/pull/81) receipt liability, [#86](https://github.com/mdnuruzzamannirob/shaaj-project/pull/86) invoice matching) |
| T-052 | Record verified supplier payment and allocation | M-3 | F-05 | 1–2 days | Pending | Done ([#87](https://github.com/mdnuruzzamannirob/shaaj-project/pull/87)) |
| T-053 | Create per-receipt stock lots and quarantine balance | M-3 | F-06 | 1–2 days | Pending | Done ([#81](https://github.com/mdnuruzzamannirob/shaaj-project/pull/81) receipt lots, [#88](https://github.com/mdnuruzzamannirob/shaaj-project/pull/88) staff quarantine balances) |
| T-054 | Claim and complete inspection with accepted and rejected counts | M-3 | F-06 | 1–2 days | Pending | Done ([#89](https://github.com/mdnuruzzamannirob/shaaj-project/pull/89)) |
| T-055 | Record damaged movement and disposal with cost proof | M-3 | F-06 | 1–2 days | Pending | Done ([#90](https://github.com/mdnuruzzamannirob/shaaj-project/pull/90)) |
| T-056 | Carry original lot cost through warehouse transfer | M-3 | F-06 | 1–2 days | Pending | Done ([#82](https://github.com/mdnuruzzamannirob/shaaj-project/pull/82) transfer provenance) |
| T-057 | Create and approve supplier-return claim | M-3 | F-05 | 1–2 days | Pending | Done ([#91](https://github.com/mdnuruzzamannirob/shaaj-project/pull/91)) |
| T-058 | Complete supplier handover and post credit in one transaction | M-3 | F-05 | 1–2 days | Pending | Done ([#92](https://github.com/mdnuruzzamannirob/shaaj-project/pull/92)) |
| T-059 | Add FIFO allocation and post receipt-lot costs | M-3 | F-20 | 1–2 days | Pending | Done ([FIFO cost posting](../apps/api/src/modules/finance/services/inventory-cost.service.ts), dispatch wiring in T-082) |
| T-060 | Add stock valuation by condition and warehouse | M-3 | F-20 | 1–2 days | Pending | Done ([#94](https://github.com/mdnuruzzamannirob/shaaj-project/pull/94); shipment lifecycle wiring follows T-082 and T-086) |
| T-061 | Map zones to service areas and delivery rates | M-4 | F-11 | 1–2 days | Pending | Done ([#95](https://github.com/mdnuruzzamannirob/shaaj-project/pull/95); operational coverage and rates require configuration) |
| T-062 | Implement guest basket proof and item edits | M-4 | F-07 | 1–2 days | Pending | Done ([#96](https://github.com/mdnuruzzamannirob/shaaj-project/pull/96); sign-in merge follows T-063) |
| T-063 | Merge lines during sign-in once | M-4 | F-07 | 1–2 days | Pending | Done ([#97](https://github.com/mdnuruzzamannirob/shaaj-project/pull/97)) |
| T-064 | Build wishlist and size selector | M-4 | F-07 | 1–2 days | Pending | Wishlist API implemented ([API-028–030](07_api_documentation.md#api-028)); storefront size selector UI pending |
| T-065 | Price a basket and show eligible delivery | M-4 | F-08 | 1–2 days | Pending | Quote and delivery API implemented ([API-031](07_api_documentation.md#api-031)); checkout UI pending |
| T-066 | Add coupon entry and total summary | M-4 | F-08 | 1–2 days | Pending | Coupon and totals API implemented ([API-031](07_api_documentation.md#api-031)); storefront entry and summary UI pending |
| T-067 | Test stale quote rejection | M-4 | F-08 | 1–2 days | Pending | Done (quote freshness tested in PostgreSQL and through [order placement](07_api_documentation.md#api-032)) |
| T-068 | Create order, snapshots and holds together | M-4 | F-09 | 1–2 days | Pending | Done ([COD order placement](07_api_documentation.md#api-032)); online providers and risk rules follow their tasks |
| T-069 | Protect guest receipts and account history | M-4 | F-09 | 1–2 days | Pending | Done ([API-033–034](07_api_documentation.md#api-033)) |
| T-070 | Render invoice and order timeline | M-4 | F-09 | 1–2 days | Pending | Backend done ([shopper invoice](07_api_documentation.md#api-036), [staff detail](07_api_documentation.md#api-120) and [staff invoice](07_api_documentation.md#api-195)); storefront and admin rendering pending |
| T-071 | Cancel orders and release holds once | M-4 | F-09 | 1–2 days | Pending | COD and unpaid online cancellation plus verified online cancellation review implemented ([shopper](07_api_documentation.md#api-035), [staff](07_api_documentation.md#api-181), [refund request](07_api_documentation.md#api-201)); cancellation UI, carrier booking void and live provider payout remain pending |
| T-072 | Implement COD collection records | M-4 | F-10 | 1–2 days | Pending | Backend done (one pending collection per COD order, void on cancellation, [receipt status](07_api_documentation.md#api-034)); verified collections and reconciliation follow T-078 and T-106 |
| T-073 | Open bKash sandbox session | M-4 | F-10 | 1–2 days | Pending | Backend implemented and fixture-tested ([API-037](07_api_documentation.md#api-037)); provider sandbox smoke test needs bKash sandbox credentials and HTTPS callback URL |
| T-074 | Verify bKash attempt against stored total | M-4 | F-10 | 1–2 days | Pending | Backend implemented and fixture-tested ([API-039](07_api_documentation.md#api-039)); provider acceptance pending sandbox credentials and callback access |
| T-075 | Open SSLCommerz sandbox session | M-4 | F-10 | 1–2 days | Pending | Backend implemented and fixture-tested ([API-037](07_api_documentation.md#api-037)); billing UI and provider sandbox acceptance pending |
| T-076 | Verify IPN independently | M-4 | F-10 | 1–2 days | Pending | Backend implemented and fixture-tested ([API-039](07_api_documentation.md#api-039)); provider sandbox acceptance pending |
| T-077 | Test duplicate and late callback handling | M-4 | F-10 | 1–2 days | Pending | Backend fixture-tested ([API-039](07_api_documentation.md#api-039)); concurrent replay, legacy order locks, late capture, expiry race and reused transaction references covered; provider acceptance pending |
| T-078 | Record verified online settlement and COD collection status | M-4 | F-10 | 1–2 days | Pending | Backend implemented ([online payout](07_api_documentation.md#api-040), [payment status](07_api_documentation.md#api-121), [history](07_api_documentation.md#api-199)); staff evidence recording and COD due/void status covered; UI and live payout acceptance pending; delivered COD matching and fee posting implemented in T-105–107 and T-109 |
| T-079 | Version deterministic order risk rules and record assessment | M-4 | F-09 | 1–2 days | Pending | Backend done ([rule versions](07_api_documentation.md#api-223)); atomic placement assessment, version/condition snapshots and verified-account COD return history covered; rules disabled by default, review queue and dispatch gate follow T-080/T-082 |
| T-080 | Build manual review queue and block packing while pending | M-4 | F-09 | 1–2 days | Pending | Backend done ([review queue](07_api_documentation.md#api-225), [decisions](07_api_documentation.md#api-227), [packing gate](07_api_documentation.md#api-181)); UI pending; paid rejection retains hold and refund-review evidence for T-127 |
| T-081 | Detect inactive unconverted baskets and track reminder state | M-4 | F-07 | 1–2 days | Pending | Backend done ([inactive basket status](07_api_documentation.md#api-219)); bounded optional detection and transactional lifecycle tracking covered; UI, consent/cap policy, reminder queue/send and recovery links follow T-116 |
| T-082 | Add risk-cleared packing and FIFO carrier handover | M-5 | F-11 | 1–2 days | Pending | Backend done ([manual parcel plans](07_api_documentation.md#api-134), [FIFO handover](07_api_documentation.md#api-183)); multi-warehouse allocation, partial dispatch and manual cancellation covered; UI and provider booking/tracking follow their tasks |
| T-083 | Test Pathao booking and tracking | M-5 | F-11 | 1–2 days | Pending | Backend and public-sandbox booking/tracking done ([retained smoke evidence](evidence/2026-12-21-pathao-sandbox.md)); configured merchant/warehouse acceptance, UI, provider void, callbacks and delivered finance posting remain separate; exact whole-taka single-parcel COD only |
| T-084 | Test Steadfast booking and tracking | M-5 | F-11 | 1–2 days | Pending | Backend implemented and fixture-tested ([booking contract](07_api_documentation.md#api-134)); live merchant booking/tracking acceptance and UI pending |
| T-085 | Test REDX booking and tracking | M-5 | F-11 | 1–2 days | Pending | Backend implemented and fixture-tested ([booking contract](07_api_documentation.md#api-134)); merchant sandbox acceptance and UI pending |
| T-086 | Record RTO condition, cost recovery and restocking | M-5 | F-11 | 1–2 days | Pending | Staff backend done ([shipment actions](07_api_documentation.md#api-183)); UI and automatic carrier event ingestion pending. Delivery processing follows T-108. |
| T-087 | Check eligibility and claimable units | M-5 | F-12 | 1–2 days | Pending | Signed-in eligibility and claim submission backend done ([API-042](07_api_documentation.md#api-042)); storefront, production policy configuration and automatic delivery evidence pending. Guest assistance and approval follow T-088. |
| T-088 | Add guest assistance and approval queue | M-5 | F-12 | 1–2 days | Pending | Staff backend done ([API-135](07_api_documentation.md#api-135), [API-184](07_api_documentation.md#api-184), [API-202](07_api_documentation.md#api-202)); admin UI and live operational contact verification pending. |
| T-089 | Inspect received returns | M-5 | F-12 | 1–2 days | Pending | Receipt and condition inspection backend done ([API-184](07_api_documentation.md#api-184)); admin UI and cost-linked inventory and financial posting follow T-110 and T-111. |
| T-090 | Reserve equal-price replacement variants | M-5 | F-12 | 1–2 days | Pending | Customer exchange request and staff replacement hold backend done ([API-043](07_api_documentation.md#api-043), [API-185](07_api_documentation.md#api-185)); UI and replacement dispatch pending. |
| T-091 | Track replacement dispatch | M-5 | F-12 | 1–2 days | Pending | Manual handover and owner tracking backend done ([API-185](07_api_documentation.md#api-185), [API-189](07_api_documentation.md#api-189)); UI and verified delivery posting pending. |
| T-092 | Enforce refund caps and record provider proof | M-5 | F-12 | 1–2 days | Pending | Captured cap and manual verified evidence backend done ([API-044](07_api_documentation.md#api-044), [API-186](07_api_documentation.md#api-186)); UI, live payout acceptance and automatic provider verification pending. Financial ledger posting follows T-111. |
| T-093 | Verify purchase before rating | M-5 | F-15 | 1–2 days | Pending | Buyer create/edit/history backend done ([API-045](07_api_documentation.md#api-045), [API-046](07_api_documentation.md#api-046), [API-191](07_api_documentation.md#api-191)); UI and public moderation follow separate work. |
| T-094 | Moderate feedback and refresh the average | M-5 | F-15 | 1–2 days | Pending | Moderation and approved-only public rating backend done ([API-171](07_api_documentation.md#api-171), [API-187](07_api_documentation.md#api-187)); storefront and admin UI pending. |
| T-095 | Apply notification preferences and SMS delivery | M-5 | F-16 | 1–2 days | Pending | Preferences, durable SMS queue and fixture-verified Twilio worker done ([API-047](07_api_documentation.md#api-047)); live sender/handset acceptance, UI and order event wiring pending. |
| T-096 | Send order, payment and delivery updates | M-5 | F-16 | 1–2 days | Pending | Current order, verified payment, dispatch and RTO event producers, inbox and worker delivery implemented ([API-192](07_api_documentation.md#api-192)); staff-verified final delivery notices implemented in T-108. Provider acceptance and UI pending. |
| T-097 | Send after-sales notices and test retries | M-5 | F-16 | 1–2 days | Pending | Return, exchange and refund notices plus bounded email/SMS retries done ([API-192](07_api_documentation.md#api-192)); live provider and UI acceptance pending. |
| T-098 | Aggregate net receipts with local date boundaries | M-5 | F-17 | 1–2 days | Pending | Sales report backend done ([API-050](07_api_documentation.md#api-050)); analytics UI pending. Conversion and top sellers follow T-099. |
| T-099 | Calculate visit conversion and top sellers | M-5 | F-17 | 1–2 days | Pending | Backend implemented ([visit capture](07_api_documentation.md#api-049), [conversion and top sellers](07_api_documentation.md#api-050)); storefront instrumentation and report UI pending. |
| T-100 | Render charts and customer reports | M-5 | F-17 | 1–2 days | Pending | Customer report backend implemented ([API-050](07_api_documentation.md#api-050)); chart rendering and customer report UI pending. |
| T-101 | Confirm release permissions and retention | M-5 | F-18 | 1–2 days | Done | [Role allocation and retention schedule](12_security_note.md#release-staff-permissions) documented. Production grant verification follows release rehearsal and automated cleanup follows T-123. |
| T-102 | Rehearse isolated restore and queue recovery | M-5 | F-18 | 1–2 days | Done | Synthetic PostgreSQL restore and notification recovery verified ([test harness](../scripts/test-integration.sh)); encrypted restore follows T-124 and host RPO/RTO remain pending. |
| T-103 | Run deployment and rollback rehearsal | M-5 | F-18 | 1–2 days | Pending | [Local rollout and rollback passed](13_deployment_guide.md#local-deployment-and-rollback-rehearsal); hosted staging rehearsal pending. |
| T-104 | Execute end-to-end launch checks and record results | M-5 | F-09 | 1–2 days | Pending | [Backend launch checks passed locally](14_test_plan.md#backend-launch-evidence); browser, hosted, live-provider and T-127 acceptance remain pending. |
| T-105 | Record COD statement headers and lines with arithmetic checks | M-5 | F-10 | 1–2 days | Pending | [Statement intake and reads implemented](07_api_documentation.md#api-230); admin UI pending. Matching follows T-106. |
| T-106 | Match delivered COD collections and preserve unresolved lines | M-5 | F-10 | 1–2 days | Pending | [Manual matching backend implemented](07_api_documentation.md#api-231); UI and live courier statement acceptance pending. Scheduled reconciliation follows T-107. |
| T-107 | Schedule bounded unmatched-line reconciliation | M-5 | F-10 | 1–2 days | Pending | [Opt-in worker and attempt metadata implemented](07_api_documentation.md#api-231); hosted worker and live statement acceptance pending. |
| T-108 | Post delivered order revenue and original cost events | M-5 | F-20 | 1–2 days | Pending | [Staff-verified delivery, revenue and original cost posting](07_api_documentation.md#api-183) implemented. UI and automatic carrier event acceptance pending. |
| T-109 | Post collection fees separately from earned revenue | M-5 | F-20 | 1–2 days | Pending | Backend posts online and matched COD fee debits once and backfills verified historical evidence. Live statements and reporting UI pending. |
| T-110 | Link returned and replacement units to original cost issues | M-5 | F-12 | 1–2 days | Pending | [Original receipt cost links and replacement lineage implemented](07_api_documentation.md#api-184); UI pending. Recovery and credits follow T-111. |
| T-111 | Post return cost recoveries and component refund credits | M-5 | F-20 | 1–2 days | Pending | Backend restores linked stock, reverses original COGS and posts verified earned-revenue credits ([return inspection](07_api_documentation.md#api-184), [refund verification](07_api_documentation.md#api-186)); reporting UI and live provider acceptance pending. |
| T-112 | Create expense categories and draft expense editor | M-5 | F-20 | 1–2 days | Pending | [Category and draft APIs implemented](07_api_documentation.md#api-255); editor UI pending. Posting and reversals follow T-113. |
| T-113 | Post expense and compensating correction with audit | M-5 | F-20 | 1–2 days | Pending | [Backend posting and compensating reversal implemented](07_api_documentation.md#api-262); admin UI pending. No live provider dependency. |
| T-114 | Build COGS, valuation and profit views with source links | M-5 | F-20 | 1–2 days | Pending | [Backend reports and ledger source references](07_api_documentation.md#api-269) implemented. Existing valuation exposes the warehouse breakdown. Admin UI pending; no live provider dependency. |
| T-115 | Build net expense report by category | M-5 | F-20 | 1–2 days | Pending | [Backend categorized expense report implemented](07_api_documentation.md#api-265); staff report UI pending. No live provider dependency. |
| T-116 | Issue expiring recovery links and recheck consent at send | M-5 | F-07 | 1–2 days | Pending | [Backend queue, consent recheck and expiring links](07_api_documentation.md#api-220) implemented. Redemption follows T-117. Storefront and live SMTP acceptance pending; worker delivery defaults disabled. |
| T-117 | Restore valid carts, reprice and flag unavailable variants | M-5 | F-07 | 1–2 days | Pending | [Backend recovery API](07_api_documentation.md#api-221) implemented. Current price and stock availability are returned without reserving stock. Storefront and live-email journey pending. |
| T-118 | Create customer support ticket and own list views | M-5 | F-12 | 1–2 days | Pending | [Customer create and own-list API implemented](07_api_documentation.md#api-232). Staff conversations follow T-119, UI pending. No live provider dependency. |
| T-119 | Implement scoped conversations and staff replies | M-5 | F-12 | 1–2 days | Pending | [Conversation, agent queue and reply backend implemented](07_api_documentation.md#api-234). Assignment and resolution follow T-120. Customer and staff UI pending; no live provider dependency. |
| T-120 | Assign and resolve tickets with status notices | M-5 | F-12 | 1–2 days | Pending | [Staff assignment and status backend implemented](07_api_documentation.md#api-239). Inbox notices are transactional; admin and customer UI pending. No live provider dependency. |
| T-121 | Implement verified data access request and scoped export | M-5 | F-02 | 1–2 days | Pending | [Backend request, review and same-session export APIs](07_api_documentation.md#api-243) implemented. Customer and staff UI pending. No live provider dependency. |
| T-122 | Implement deletion review and eligible anonymization | M-5 | F-02 | 1–2 days | Pending | [Backend review and eligible anonymization](07_api_documentation.md#api-248) implemented. UI and operational hold review pending. No live provider dependency. |
| T-123 | Schedule retention cleanup using approved policy | M-5 | F-02 | 1–2 days | Pending | [Scheduled worker and local PostgreSQL rehearsal](13_deployment_guide.md#privacy-retention-worker) implemented. Hosted report-only rehearsal and operational hold review pending. No UI or live provider dependency. |
| T-124 | Run encrypted backup and isolated restore verification | M-5 | F-18 | 1–2 days | Pending | [Local encrypted rehearsal and runbook](13_deployment_guide.md#encrypted-backup-rehearsal) implemented. Hosted artifact storage, key custody and release RPO/RTO remain pending. No UI dependency. |
| T-125 | Show restricted backup and recovery history | M-5 | F-18 | 1–2 days | Pending | [Restricted history API](07_api_documentation.md#api-249) already implemented in T-018. Backup and restore status, safe projection and pagination verified. Admin UI and hosted history ingestion pending. |
| T-126 | Reconcile sample end-to-end receipts, costs and profit | M-5 | F-20 | 1–2 days | Pending | Done ([end-to-end finance reconciliation test](../apps/api/test/integration/finance.integration-spec.ts) verified in isolated PostgreSQL). Admin UI and live courier statement acceptance remain separate. |
| T-127 | Replay flagged paid order cancellation and refund review | M-5 | F-09 | 1–2 days | Done (backend) | Staff API atomically requests the full verified refund, cancels and releases holds; tested with PostgreSQL. Admin UI and live provider payout remain separate acceptance. |
| T-128 | Test duplicate and mismatched courier statement lines | M-5 | F-10 | 1–2 days | Done (backend test) | Existing mounted PostgreSQL integration verifies duplicate tracking, invalid batch arithmetic, COD amount mismatch, prior-match replay and competing batches. Live courier statements and admin UI remain separate acceptance. |
| T-129 | Verify withdrawal after reminder queue and privacy export isolation | M-5 | F-02 | 1–2 days | Done (backend tests) | PostgreSQL tests verify queued reminders are suppressed after consent withdrawal and privacy exports reject other owners, sessions and expired proofs. Live email and browser UI acceptance remain separate. |

## 4. Definition of Done

The linked acceptance cases pass. Loading, error and empty states work. Include test evidence and any changed schema or API documentation. Merge the reviewed change into main.

## 5. Weekly Log

| Week | Planned | Done | Blocker | Next |
| --- | --- | --- | --- | --- |
| Pre-start | Confirm capacity and provider access | No sprint recorded | Schedule unknown | Size first milestone |

## 6. Risks & Blockers

| Risk | Impact | Action | Owner |
| --- | --- | --- | --- |
| Provider access pending | Integration tests cannot complete | Arrange test accounts and fixtures | Nirob |
| Unknown return rules | Refund behavior cannot be signed off | Set limits before F-12 review | Nirob |
| Stock races | Overselling | Replay last-unit test before release | Engineering |

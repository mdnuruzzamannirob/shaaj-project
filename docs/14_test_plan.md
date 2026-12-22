# 14. Test Plan

| Field | Value |
| --- | --- |
| Document ID | DOC-14 |
| Phase | Finish |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-21 |

## 1. Scope

**In scope** — Extended purchase journeys, operations, integrations and failure recovery.

**Out of scope** — Disabled optional providers and non-goals in DOC-01.

## 2. Strategy

| Level | Tool | Target |
| --- | --- | --- |
| Unit | Vitest | Totals, eligibility, state transitions |
| API / Integration | Vitest, Supertest, PostgreSQL and Redis | Permissions, rollback and callback races |
| End-to-end | Playwright | Buyer and staff journeys |
| Manual | Device browsers and keyboard | Fit charts, localization and accessibility |
| Basic security | Supertest and controlled staging checks | Ownership, CSRF, throttling and redaction |

Use Supertest against the Express app returned from app.ts; avoid binding server.ts for unit and HTTP integration tests.

## 3. Test Environment

Use isolated staging with a resettable supplier, two warehouses, a navy shirt in M and L, two customers and limited staff accounts. Reset data per case. Use provider-issued sandbox fixtures only. Test Chrome, Safari, Firefox and Edge, plus Android Chrome and iOS Safari.

## 4. Test Cases

| ID | Feature | Scenario | Steps | Expected | Priority | Result | Date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TC-001 | F-01 | An active account | The user resets the password | Previous sessions stop working | High | Not run | — |
| TC-002 | F-01 | A used reset link | The user submits it again | The password stays unchanged | High | Not run | — |
| TC-003 | F-01 | A catalog editor | They assign themselves a role | Access is denied | High | Not run | — |
| TC-004 | F-02 | Two shipping addresses | I select a new default | Only that shipping address is the default | High | Not run | — |
| TC-005 | F-02 | An existing order | I edit the address book | The order retains its original address | High | Not run | — |
| TC-006 | F-02 | A customer withdraws recovery consent | The next reminder is processed | No recovery message is sent | High | Passed in API integration | [Reminder suppression integration](../apps/api/test/integration/abandoned-cart.integration-spec.ts) queues a reminder, withdraws consent, and verifies no fixture message is sent. |
| TC-007 | F-02 | A verified deletion request | An authorized reviewer resolves it | Eligible contact data is anonymized and necessary order amounts remain | High | Passed in API integration | [Privacy HTTP integration](../apps/api/test/integration/privacy-export.integration-spec.ts) |
| TC-008 | F-03 | A complete draft | I publish it | The product appears in its public collection | High | Not run | — |
| TC-009 | F-03 | An existing SKU | I reuse it for another size | The second variant is rejected | High | Not run | — |
| TC-010 | F-04 | A red M and blue L | I filter for red L | Neither variant matches | High | Not run | — |
| TC-011 | F-04 | A draft product | I search its exact title | The draft stays hidden | High | Not run | — |
| TC-012 | F-05 | Ten units ordered | I receive six | Four remain outstanding | High | Not run | — |
| TC-013 | F-05 | Four outstanding | I attempt to receive five | The receipt is rejected | High | Not run | — |
| TC-014 | F-05 | A supplier invoice for BDT 1000 and a payment of BDT 600 | Finance records the payment | Outstanding is BDT 400 | High | Not run | — |
| TC-015 | F-05 | Two defective units at BDT 100 each | An approved purchase return completes | Stock falls by two units in the relevant bucket and supplier liability decreases BDT 200 | High | Not run | — |
| TC-016 | F-06 | One available unit | Two shoppers reserve concurrently | Exactly one reservation succeeds | High | Pass (reservation service) | Parallel order transactions and concurrent checkout HTTP submissions |
| TC-017 | F-06 | A released hold | Expiry runs again | Stock stays unchanged | High | Not run | — |
| TC-018 | F-06 | Two free units | I transfer three | Neither warehouse balance changes | High | Not run | — |
| TC-019 | F-06 | Ten quarantined units | Inspection accepts eight and rejects two | Eight become sellable and two remain damaged | High | Pass (API integration) | Partial inspections across two results in isolated PostgreSQL |
| TC-020 | F-06 | Two damaged units | Staff confirm their disposal twice | The loss and stock decrement occur once | High | Pass (API integration) | Disposal replay and distinct-key retry in isolated PostgreSQL |
| TC-021 | F-07 | Matching guest and account lines | I sign in | Quantities combine once | High | Not run | — |
| TC-022 | F-07 | A discontinued item | I open my cart | The item is flagged and checkout requires removal | High | Not run | — |
| TC-023 | F-07 | A consenting customer with an inactive cart | The recovery job runs twice | One reminder is queued for its configured window | High | Not run | — |
| TC-024 | F-07 | A recovered garment is now repriced | The shopper restores the cart | The new price is shown and requires confirmation | High | Not run | — |
| TC-025 | F-08 | An eligible address | I select delivery | The total includes the quoted fee | High | Not run | — |
| TC-026 | F-08 | A changed price | I submit the old quote | The store requests confirmation of the new total | High | Pass (service integration) | PostgreSQL rejects changed prices, delivery fees, unavailable stock and expired quotes; confirmed through the order HTTP endpoint in T-068 |
| TC-027 | F-09 | A completed submission | I retry with the same key | The original order returns | High | Pass (API integration) | Replays the recorded order and leaves one reservation set in PostgreSQL |
| TC-028 | F-09 | A dispatched order | I request cancellation | The order stays dispatched | High | Pass (API integration) | The owning customer receives 409, and PostgreSQL retains the order status and hold. |
| TC-029 | F-09 | A flagged COD order | An operator tries to pack it | Packing is refused until review approval | High | Pass (API integration) | [Risk review integration](../apps/api/test/integration/risk-review.integration-spec.ts) |
| TC-030 | F-09 | A risky paid order is rejected | Finance approves cancellation | One eligible refund is requested and its hold releases | High | Passed in API integration | [Risk review integration](../apps/api/test/integration/risk-review.integration-spec.ts) verifies one full-amount request, same-key replay, audit, cancellation, hold release and refund approval. Live payout is separate. |
| TC-031 | F-10 | A matching verified transaction | The callback arrives twice | One payment is recorded | High | Pass (provider fixtures and PostgreSQL) | Concurrent HTTP callbacks for both gateways confirm once, including quote-less legacy orders. Reused transaction references require review. |
| TC-032 | F-10 | A different amount | The callback arrives | The order remains unconfirmed for online payment | High | Pass (bKash and SSLCommerz fixtures) | The payment enters review and PostgreSQL records no order confirmation. |
| TC-033 | F-10 | Two COD orders each BDT 500 and a courier fee of BDT 50 | The batch is matched | Gross is BDT 1000 and net BDT 950 with both collections matched once | High | Not run | — |
| TC-034 | F-10 | An already matched payout | The same line is imported again | No second match is created | High | Not run | — |
| TC-035 | F-11 | A packed order | The courier accepts handover | The timeline shows dispatch | High | Not run | — |
| TC-036 | F-11 | A failed delivery | Staff records carrier RTO and inspects the parcel | Stock remains unavailable until inspection, then only sellable units become available at their original cost | High | Passed against isolated PostgreSQL | [Mounted shipment integration](../apps/api/test/integration/shipment-handover.integration-spec.ts) |
| TC-037 | F-12 | A qualifying return | Staff accept a sellable unit | Stock increases once | High | Not run | — |
| TC-038 | F-12 | A fully refunded line | Staff request another refund | The second refund is refused | High | Not run | — |
| TC-039 | F-12 | A buyer opens a ticket | Staff reply and resolve it | The conversation and status are visible to the buyer | High | Not run | — |
| TC-040 | F-12 | A different customer | They try the ticket ID | The conversation is inaccessible | High | Not run | — |
| TC-041 | F-13 | An expired coupon | I apply it | The quote excludes the discount | High | Not run | — |
| TC-042 | F-13 | One redemption left | Two orders compete | Only one receives the discount | High | Not run | — |
| TC-043 | F-14 | An active lookbook | I select a published garment | Its detail page opens | Medium | Not run | — |
| TC-044 | F-14 | An invalid image | I upload it | No public asset is created | Medium | Not run | — |
| TC-045 | F-15 | A pending review | Staff approve it | The public average includes it | Medium | Not run | — |
| TC-046 | F-15 | An undelivered order | I submit a rating | The store rejects it | Medium | Not run | — |
| TC-047 | F-16 | A shipped order | The event replays | No second inbox entry appears | High | Not run | — |
| TC-048 | F-16 | An unavailable mail service | An order completes | The order persists for notification retry | High | Not run | — |
| TC-049 | F-17 | One paid order of BDT 900 | A BDT 100 refund succeeds | Net receipts show BDT 800 | Medium | Passed against isolated PostgreSQL | [Sales report HTTP integration](../apps/api/test/integration/net-receipts.integration-spec.ts) |
| TC-050 | F-17 | Zero visits | I view conversion | The API returns a null conversion rate and the chart shows unavailable | Medium | API integration covered; UI pending | [Mounted reports](../apps/api/test/integration/net-receipts.integration-spec.ts) |
| TC-051 | F-18 | An authorized policy change | I save it | An audit entry identifies the editor | High | Not run | — |
| TC-052 | F-18 | A public visitor | They request audit history | Access is denied | High | Not run | — |
| TC-053 | F-18 | A simulated database outage | The latest verified backup is restored into isolation | Stock, outstanding payables and financial events reconcile before release | High | Passed with synthetic PostgreSQL data | [Rehearsal harness](../scripts/test-integration.sh) |
| TC-054 | F-19 | A product page | I switch language | The same garment remains selected | High | Not run | — |
| TC-055 | F-19 | A customer | I follow an admin link | Staff data stays hidden | High | Not run | — |
| TC-056 | F-20 | Two delivered units priced BDT 500 each with BDT 300 cost per unit | Finance runs the merchandise report | Net merchandise revenue is BDT 1000 and COGS BDT 600 | High | Not run | — |
| TC-057 | F-20 | A BDT 200 posted operating expense | The report refreshes | Operating profit decreases by BDT 200 without changing COGS | High | Not run | — |
| TC-058 | F-20 | One BDT 300 unit is returned sellable and credited BDT 500 | The refund and restock are posted | Net revenue falls BDT 500 and COGS reverses BDT 300 once | High | Not run | — |
| TC-059 | F-20 | A posted expense is corrected | Finance submits a replacement with reason | The original remains visible alongside its reversal and correction | High | Not run | — |
| TC-060 | F-01 | Incorrect password | Sign in with a known email and incorrect secret | Generic rejection and no session | High | Not run | — |
| TC-061 | F-07 | Basket lifecycle | Add one M, change to two and remove | Subtotal changes and basket returns to empty | High | Not run | — |
| TC-062 | F-10 | Cancelled gateway | Cancel hosted checkout and return to cart | No paid status or dispatch and hold expires once | High | Not run | — |
| TC-063 | F-09 | Another buyer | Request customer B’s order as customer A | No order data returned | High | Pass (API integration) | Receipt and invoice reads return 404 for a different signed-in buyer. |
| TC-064 | F-03 | Catalog lifecycle | Create draft, add price and photo, publish, edit and archive | Only published garment visible, existing receipt unchanged | High | Not run | — |
| TC-065 | F-08 | Order total | Quote two units at 50,000 each, discount 5,000, tax 2,000 and shipping 6,000 | Total is 103,000 paisa | High | Not run | — |
| TC-066 | F-10 | Expired hold | Expire order, then verify a successful callback | Funds enter review and inventory stays free | High | Not run | — |
| TC-067 | F-09 | Guest isolation | Open receipt number without its cookie | No customer data returned | High | Pass (API integration) | Missing and unrelated proofs are denied. Account history lists only the caller's orders. |
| TC-068 | F-11 | Successful COD | Receive SKU into quarantine, accept inspection, order, clear risk, pack, hand over, deliver and reconcile COD | One dispatch cost issue per allocated lot and one matched collection | High | Not run | — |
| TC-069 | F-12 | Size change | Inspect original M, reserve L and dispatch replacement | M restored once, L dispatched once | High | Replacement handover passed in PostgreSQL, original restoration pending T-110/T-111 | [HTTP integration](../apps/api/test/integration/return-eligibility.integration-spec.ts) |
| TC-070 | F-01 | Logout | Replay a revoked refresh token | No new session | High | Not run | — |
| TC-071 | F-10 | Online purchase | Pay through sandbox, verify server response, refresh receipt | One paid attempt and one confirmed order | High | Not run | — |
| TC-072 | F-06 | Inspection concurrency | Claim 6 of 10 quarantined units, then try claiming another 5 concurrently | At most 10 total claimed; sellable stock remains unchanged until completion | High | Not run | — |
| TC-073 | F-05 | Supplier invoice matching | Receive 10 units at BDT 300; attach one BDT 3,000 matching invoice twice | Only BDT 3,000 receipt liability is posted; duplicate invoice rejected or replayed | High | Not run | — |
| TC-074 | F-05 | Supplier credit and stock claim | Approve return of two free sellable units, then attempt buyer reservation for claimed units | Buyer cannot reserve claimed units; completion decreases physical units and posts one credit | High | Partial (API integration) | Claim reserves stock and handover posts one credit; buyer HTTP coverage follows T-068 |
| TC-075 | F-06 | FIFO transfer and shipment | Receive 2 units at BDT 300 then 2 at BDT 350; transfer original provenance; dispatch 3 | Cost issues total BDT 950; remaining unit costs BDT 350 | High | Pass (transfer, FIFO service and dispatch HTTP) | PostgreSQL HTTP handover records BDT 950 for the first three units; multi-warehouse parcel replay leaves outstanding holds intact |
| TC-076 | F-20 | Operational profit example | Execute the ten-shirt receipt, inspection, supplier return, disposal, sale, expense and fee scenario in DOC-06 | Outstanding supplier balance BDT 2,700 before payment, remaining inventory BDT 1,800, operating loss BDT 150 | High | Passed in API integration | [Finance reconciliation integration](../apps/api/test/integration/finance.integration-spec.ts) |
| TC-077 | F-20 | Return and refund component | Return one BDT 300 cost item from delivered BDT 500 merchandise sale, inspect sellable and verify refund twice | One BDT 500 merchandise credit and BDT 300 COGS reversal; stock restored once | High | Not run | — |
| TC-078 | F-20 | Pre-delivery return | Pay online, dispatch then return to origin before verified delivery | In-transit inventory restored; no earned revenue or COGS; repayment affects collection only | High | Not run | — |
| TC-079 | F-20 | Replacement delivery | Replace one returned sellable size with equal-price SKU; deliver replacement | Original cost recovery and replacement cost appear once; no second merchandise revenue | High | Not run | — |
| TC-080 | F-20 | Expense reversal | Post BDT 200 expense, reverse with reason, post BDT 180 correction | Net expense BDT 180; original and compensating postings visible | High | Not run | — |
| TC-081 | F-10 | Courier batch dispute | Submit batch net not equal gross less fee; correct and supply duplicate tracking from prior match | Invalid arithmetic refused; prior matched payment cannot be matched again | High | Passed in API integration | [Mounted COD statement integration](../apps/api/test/integration/online-settlement.integration-spec.ts) checks batch/header arithmetic, duplicate rows, COD amount mismatch, prior-match replay, and concurrent duplicate batches. Live courier evidence remains separate. |
| TC-082 | F-09 | Paid order risk hold | Flag and pay online, then request packing before review; reject order | Packing denied; rejection triggers cancellation and paid refund review once | High | Passed in API integration | Risk rejection retains the verified payment and hold; the authorized refund request then cancels once, releases the hold and rejects unrelated provider-review payments. Live payout and UI remain separate. |
| TC-083 | F-07 | Consent changes while queued | Queue recovery reminder then withdraw consent before worker sends | No reminder delivered; consent history preserved | High | Passed in API integration | [Reminder suppression integration](../apps/api/test/integration/abandoned-cart.integration-spec.ts) verifies an empty send capture and suppressed reminder state with no recovery digest. |
| TC-084 | F-07 | Recovery replay | Consume owner-verified link, then reuse link after catalog repricing | Second consumption fails; restored basket is priced at current rates with no hold | High | Not run | — |
| TC-085 | F-12 | Ticket message isolation | Customer A opens ticket; B attempts to fetch and reply by ID | B sees no message and cannot post | High | Not run | — |
| TC-086 | F-02 | Privacy export access | Complete access request for A; B uses request ID and expired artifact proof | No export returned; A reauthenticates for a new scoped download | High | Passed in API integration | [Privacy HTTP integration](../apps/api/test/integration/privacy-export.integration-spec.ts). Browser UI pending. |
| TC-087 | F-02 | Privacy deletion retention | Process verified deletion request with paid orders and outstanding financial obligations | Eligible contact data anonymized, credentials revoked, required financial totals unchanged | High | Passed in API integration | [Privacy HTTP integration](../apps/api/test/integration/privacy-export.integration-spec.ts). Operational hold review and UI pending. |
| TC-088 | F-18 | Isolated recovery | Restore encrypted snapshot with integrations disabled; match stock lots, supplier obligations and statement lines | No outgoing transactional calls; all reconciled totals agree before authorized reopening | High | Passed with synthetic PostgreSQL data | [Encrypted backup rehearsal](13_deployment_guide.md#encrypted-backup-rehearsal). Hosted recovery remains pending. |

## 5. Non-functional Checks

| Check | Method | Result |
| --- | --- | --- |
| Page speed | Compare mobile product LCP p75 against 2.5 s | Not run |
| Responsive | Inspect 320, 768 and 1280 px in both languages | Not run |
| Accessibility | Review keyboard flow, labels, contrast and WCAG criteria | Not run |
| Browser support | Run critical order journeys on each target browser | Not run |
| Security | Verify DOC-12 with two isolated users and distinct finance/privacy/staff grants | Not run |
| Recovery | Restore snapshot and match stock lots, supplier balance, expense postings and external events | Local encrypted restore and fixture notice recovery passed. Hosted restore and external reconciliation pending. |
| Financial integrity | Reconcile posted income, COGS, expense, credit and statement events in paisa | Not run |
| Consent suppression | Withdraw consent after queueing and prove reminder suppressed | Not run |

## 6. Bug Log

| ID | Description | Severity | Steps | Status | Fixed in |
| --- | --- | --- | --- | --- | --- |

No defects recorded in this table.

## 7. Release Criteria

All high-priority cases must pass. Reconcile inventory count and cost, supplier liabilities, expense corrections, COD batches and finance postings. Confirm privacy request isolation, risk gates and recovery suppression. Resolve critical and high-severity defects, confirm the security controls and verify backup recovery. Require an authorized live payment smoke test before opening online payments.

### Backend launch evidence

On 2026-12-22, `pnpm test:integration --restore-rehearsal` passed against revision `193a3b7` with fresh PostgreSQL and Redis. Prisma reported no migration drift. The HTTP integration suite ran 24 files with 79 passing tests and one skip for the optional official DGHS location snapshot. Both recovery phases passed.

| Launch check | Local result | Evidence |
| --- | --- | --- |
| Reprice, place, replay and reserve stock | Pass. Same-key retries return the original order and contention protects the last unit. | [Mounted HTTP orders](../apps/api/test/integration/session-http.integration-spec.ts) |
| Receipt privacy and shipped-order cancellation | Pass. Buyer and guest scopes apply and a dispatched order rejects cancellation. | [Mounted HTTP orders](../apps/api/test/integration/session-http.integration-spec.ts) |
| Risk review and packing | Pass for COD approval and packing replay. Paid rejection reaches refund review and blocks packing. | [Risk review](../apps/api/test/integration/risk-review.integration-spec.ts) |
| Online payment sessions and callback replay | Pass with injected bKash and SSLCommerz provider fixtures. | [bKash](../apps/api/test/integration/bkash-checkout.integration-spec.ts), [SSLCommerz](../apps/api/test/integration/sslcommerz-checkout.integration-spec.ts), [callback replay](../apps/api/test/integration/payment-webhook.integration-spec.ts) |
| Handover, RTO and stock cost | Pass with PostgreSQL and fixture carrier evidence. Verified delivery revenue and cost posting follow T-108. | [Handover and RTO](../apps/api/test/integration/shipment-handover.integration-spec.ts) |
| Recovery | Pass for synthetic restore reconciliation and queued notification recovery. | [Restore harness](../scripts/test-integration.sh) |

Browser journeys, authorized live-provider smoke tests and hosted staging checks remain release gates. Paid cancellation and refund completion follow T-127.

## 8. Test Summary

| Total | Pass | Fail | Blocked | Date | Tester |
| --- | --- | --- | --- | --- | --- |
| 88 | 0 | 0 | 0 | — | Unassigned |

The table above is the release acceptance checklist. The [backend delivery audit](16_backend_delivery_audit.md) records automated evidence for implemented tasks. Some checklist cases also require storefront, provider or operational verification.

T-070 API integration covers legacy guest invoice access, the `orders.read` grant, timestamp ordering, and pricing and address snapshots after source records change. Pending or cancelled orders and incomplete snapshots do not produce invoices. Storefront and staff rendering remain pending.

T-071 API integration covers storefront CSRF, shopper proof, the `orders.transition` grant, concurrent retries, stock and coupon release, rejection while a booking is active, and one staff audit entry. Carrier booking void and paid cancellation acceptance remain pending.

T-072 API integration covers COD due on checkout, absence of duplicate records after replay, persisted BDT amount and scope, and voiding an uncollected payment on cancellation. Live payment verification and statement matching remain pending.

T-073 and T-074 API integration uses a simulated bKash v2 transport and isolated PostgreSQL. It covers session initiation from an owned order, same-key replay, callback proof, Execute timeout with Query fallback, exact BDT verification and mismatched amount handling. The stock worker test verifies expiry of an online hold and voiding its pending payment. Provider sandbox acceptance remains pending.

T-075 API integration uses a simulated SSLCommerz v4 transport and isolated PostgreSQL. It verifies quote eligibility, billing validation, checkout initiation from the stored BDT total and concurrent replay without a duplicate session. Provider acceptance and independent IPN verification remain pending.

T-076 verifies that SSLCommerz IPN uses the independent validation response, rejects unrelated references without mutation, flags verified high-risk orders while retaining their stock, and sends a validated amount mismatch to review. Provider acceptance remains pending.

The pricing fixture suite uses synthetic rates, explicit rounding and one campaign per example. It checks active windows, minimum subtotal, discount before tax, shipping added once, and stable allocation of fractional paisa. Production tax and promotion stacking remain open decisions in DOC-02.

T-077 callback HTTP tests use controlled verified provider evidence and isolated PostgreSQL. Both gateways cover concurrent replay, late capture after worker expiry, capture racing expiry, duplicate transaction references and retry after a verification outage. Late funds retain verified evidence in review without recreating reservations or confirming the expired order. Live provider acceptance remains pending.

T-078 HTTP integration verifies settlement permission and CSRF, exact gross/fee/net arithmetic, timestamp validation, paid and independently verified payment eligibility, same-key concurrency and changed-key rejection, atomic staff audit and collection timestamp, settlement history filters, safe large-value serialization and COD due status. It does not exercise real gateway payouts or delivered courier statement matching.

T-079 uses synthetic rule thresholds to check version allocation, activation/retirement, audited retries, immutable assessment evidence, distinct final COD returns within a bounded window, exclusion of old and online outcomes, guest fallback and placement assessment persistence. Unit tests cover threshold boundaries, exact large paisa and the operational field allowlist. Integration files run sequentially against their shared database because active rules change all checkout assessments; concurrency remains explicit inside the relevant HTTP tests.

T-080 HTTP integration covers review/detail permissions, CSRF, concurrent decisions and packing retries, immutable assessments and appended decisions, pending/flagged risk denial, payment and stock prerequisites, active-booking denial, COD rejection with one cancellation and stock release, and paid rejection retaining stock and verification in refund review. The legacy backfill is applied twice to a historical fixture. Finance-approved paid cancellation/refund remains T-127; handover is covered in T-082 below; TC-030 and TC-082 are not marked passed by this slice.

T-081 checks the inclusive inactivity cutoff, empty/recent/converted/expired guest exclusions, two competing detection runs, unique activity episodes, reactivation, guest expiry, merge and checkout closure, rollback, permission revocation and redacted staff projections. No recovery event is emitted and no stock is reserved by detection. Reminder queueing, consent withdrawal at send, provider delivery and recovery-link acceptance remain T-116/T-117.

T-082 HTTP fixtures use staff-verified Manual parcel references and synthetic accepted receipt lots. They cover one-per-held-quantity planning, same-key concurrency, risk/warehouse rechecks, evidenced physical handover, original FIFO costs (BDT 950 for two units at 300 and one at 350), no duplicate movement/cost, partial multi-warehouse dispatch, cancellation before issue, legacy allocation gaps and current grants. No provider booking, real carrier handover, delivery revenue/COGS or COD settlement acceptance is claimed.

T-083 local HTTP tests use controlled Pathao transport plus PostgreSQL for concurrent booking, exact frozen amounts, unsupported fractional/split COD rejection, prepaid zero collection, token renewal, uncertain submission and independent reconciliation, wrong/duplicate references, grant revocation and Manual retry compatibility. The [separate public sandbox smoke evidence](evidence/2026-12-21-pathao-sandbox.md) records a real token grant, store discovery, one synthetic prepaid booking and matching tracking response. It establishes neither production merchant configuration nor pickup, delivery, callback, COD settlement or delivered finance acceptance.

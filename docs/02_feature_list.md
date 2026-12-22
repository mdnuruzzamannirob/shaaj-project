# 02. Feature List & Requirements

| Field | Value |
| --- | --- |
| Document ID | DOC-02 |
| Phase | Planning |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Feature Inventory

| ID | Feature | Module | Release (MVP / v2 / v3) | Priority (H/M/L) | Effort (S/M/L) | Status |
| --- | --- | --- | --- | --- | --- | --- |
| F-01 | Authentication & access control | auth, users, roles, permissions | MVP | High | L | To Do |
| F-02 | Customers, addresses & privacy | customers, addresses, locations, privacy | MVP | High | M | To Do |
| F-03 | Product catalog management | products, categories, attributes, variants, collections, size-guides | MVP | High | L | To Do |
| F-04 | Product search & discovery | search | MVP | High | M | To Do |
| F-05 | Suppliers, procurement & payables | suppliers, purchases, supplier-payables, purchase-returns | MVP | High | L | To Do |
| F-06 | Inventory & quality control | inventory, quality-control | MVP | High | L | To Do |
| F-07 | Cart, wishlist & recovery | cart, wishlist | MVP | High | M | To Do |
| F-08 | Checkout | checkout | MVP | High | L | To Do |
| F-09 | Orders, fulfillment & fraud review | orders, fraud-prevention | MVP | High | L | To Do |
| F-10 | Payments & COD settlement | payments | MVP | High | L | To Do |
| F-11 | Shipping & delivery | shipping | MVP | High | L | To Do |
| F-12 | Returns, refunds, exchanges & support | returns, exchanges, refunds, support | MVP | High | L | To Do |
| F-13 | Pricing & offers | pricing, coupons, promotions, taxes | MVP | High | L | To Do |
| F-14 | Media & merchandising | media, banners, lookbooks | MVP | Medium | M | To Do |
| F-15 | Reviews & ratings | reviews | MVP | Medium | M | To Do |
| F-16 | Notifications | notifications | MVP | High | M | To Do |
| F-17 | Analytics & reports | analytics | MVP | Medium | M | To Do |
| F-18 | Settings, audit & recovery | settings, audit, health | MVP | High | L | To Do |
| F-19 | Storefront & admin experience | Web, Admin | MVP | High | L | To Do |
| F-20 | Finance, expenses & profitability | finance, expenses | MVP | High | L | To Do |

Priority and relative effort are estimates. Extended defines the planned release scope. Individual providers require separate activation.

## 2. Requirement Detail

### F-01: Authentication & access control

**User story**

As a customer, I want to regain access so that I can track my orders.

**Functional requirements**

- R-01.1: Register a unique email and verify ownership with a single-use link.
- R-01.2: Separate customer and staff login, rotate refresh tokens and revoke sessions on logout.
- R-01.3: Allow password changes and single-use password resets.
- R-01.4: Manage staff access through roles and permissions, protecting the last administrator.

**Acceptance criteria**

- Given an active account, when the user resets the password, then previous sessions stop working.
- Given a used reset link, when the user submits it again, then the password stays unchanged.
- Given a catalog editor, when they assign themselves a role, then access is denied.

**Dependencies** — None

**Wireframe link** — [P-08](05_wireframe_spec.md#p-08), [P-09](05_wireframe_spec.md#p-09), [P-10](05_wireframe_spec.md#p-10), [P-46](05_wireframe_spec.md#p-46), [P-54](05_wireframe_spec.md#p-54), [P-67](05_wireframe_spec.md#p-67), [P-84](05_wireframe_spec.md#p-84), [P-86](05_wireframe_spec.md#p-86), [P-87](05_wireframe_spec.md#p-87), [P-88](05_wireframe_spec.md#p-88), [P-89](05_wireframe_spec.md#p-89), [P-90](05_wireframe_spec.md#p-90), [P-133](05_wireframe_spec.md#p-133)

**Related API** — [API-001](07_api_documentation.md#api-001), [API-002](07_api_documentation.md#api-002), [API-003](07_api_documentation.md#api-003), [API-004](07_api_documentation.md#api-004), [API-005](07_api_documentation.md#api-005), [API-006](07_api_documentation.md#api-006), [API-007](07_api_documentation.md#api-007), [API-008](07_api_documentation.md#api-008), [API-009](07_api_documentation.md#api-009), [API-010](07_api_documentation.md#api-010), [API-011](07_api_documentation.md#api-011), [API-053](07_api_documentation.md#api-053), [API-054](07_api_documentation.md#api-054), [API-055](07_api_documentation.md#api-055), [API-056](07_api_documentation.md#api-056), [API-057](07_api_documentation.md#api-057), [API-058](07_api_documentation.md#api-058), [API-059](07_api_documentation.md#api-059), [API-060](07_api_documentation.md#api-060), [API-061](07_api_documentation.md#api-061), [API-062](07_api_documentation.md#api-062), [API-063](07_api_documentation.md#api-063), [API-196](07_api_documentation.md#api-196), [API-203](07_api_documentation.md#api-203)

### F-02: Customers, addresses & privacy

**User story**

As a customer, I want to reuse addresses so that I can check out faster.

**Functional requirements**

- R-02.1: Edit profile and manage multiple shipping and billing addresses.
- R-02.2: Select an active division, district and upazila or thana.
- R-02.3: Set one default per address type and retain past order details.
- R-02.4: Allow authorized staff to search customer histories.
- R-02.5: Record consent decisions by purpose and policy version in append-only history.
- R-02.6: Show current optional consent preferences and allow withdrawal.
- R-02.7: Accept verified personal data access and deletion requests and track review, completion or reasoned refusal.
- R-02.8: Run a retention job for expired tokens, old guest carts, recovery links and eligible personal records without deleting required financial history.

**Acceptance criteria**

- Given two shipping addresses, when I select a new default, then only that shipping address is the default.
- Given an existing order, when I edit the address book, then the order retains its original address.
- Given a customer withdraws recovery consent, when the next reminder is processed, then no recovery message is sent.
- Given a verified deletion request, when an authorized reviewer resolves it, then eligible contact data is anonymized and necessary order amounts remain.

**Dependencies** — F-01

**Wireframe link** — [P-16](05_wireframe_spec.md#p-16), [P-17](05_wireframe_spec.md#p-17), [P-35](05_wireframe_spec.md#p-35), [P-48](05_wireframe_spec.md#p-48), [P-49](05_wireframe_spec.md#p-49), [P-91](05_wireframe_spec.md#p-91), [P-122](05_wireframe_spec.md#p-122), [P-127](05_wireframe_spec.md#p-127), [P-128](05_wireframe_spec.md#p-128), [P-129](05_wireframe_spec.md#p-129), [P-130](05_wireframe_spec.md#p-130)

**Related API** — [API-012](07_api_documentation.md#api-012), [API-013](07_api_documentation.md#api-013), [API-014](07_api_documentation.md#api-014), [API-015](07_api_documentation.md#api-015), [API-016](07_api_documentation.md#api-016), [API-017](07_api_documentation.md#api-017), [API-064](07_api_documentation.md#api-064), [API-065](07_api_documentation.md#api-065), [API-066](07_api_documentation.md#api-066), [API-067](07_api_documentation.md#api-067), [API-068](07_api_documentation.md#api-068), [API-069](07_api_documentation.md#api-069), [API-070](07_api_documentation.md#api-070), [API-071](07_api_documentation.md#api-071), [API-240](07_api_documentation.md#api-240), [API-241](07_api_documentation.md#api-241), [API-242](07_api_documentation.md#api-242), [API-243](07_api_documentation.md#api-243), [API-244](07_api_documentation.md#api-244), [API-245](07_api_documentation.md#api-245), [API-246](07_api_documentation.md#api-246), [API-247](07_api_documentation.md#api-247), [API-248](07_api_documentation.md#api-248)

### F-03: Product catalog management

**User story**

As a catalog editor, I want to publish complete garments so that shoppers can select the correct fit.

**Functional requirements**

- R-03.1: Maintain localized products, fabric, fit, care, categories and subcategories.
- R-03.2: Define size and color attributes and assign or generate unique SKUs.
- R-03.3: Link measurement charts, collections, related and featured products.
- R-03.4: Support bulk edits and archive without erasing history.
- R-03.5: Require a priced variant and image before publishing.

**Acceptance criteria**

- Given a complete draft, when I publish it, then the product appears in its public collection.
- Given an existing SKU, when I reuse it for another size, then the second variant is rejected.

**Dependencies** — F-01

**Wireframe link** — [P-06](05_wireframe_spec.md#p-06), [P-13](05_wireframe_spec.md#p-13), [P-14](05_wireframe_spec.md#p-14), [P-50](05_wireframe_spec.md#p-50), [P-51](05_wireframe_spec.md#p-51), [P-52](05_wireframe_spec.md#p-52), [P-53](05_wireframe_spec.md#p-53), [P-77](05_wireframe_spec.md#p-77), [P-85](05_wireframe_spec.md#p-85), [P-97](05_wireframe_spec.md#p-97), [P-100](05_wireframe_spec.md#p-100), [P-101](05_wireframe_spec.md#p-101), [P-102](05_wireframe_spec.md#p-102), [P-103](05_wireframe_spec.md#p-103), [P-109](05_wireframe_spec.md#p-109), [P-110](05_wireframe_spec.md#p-110), [P-111](05_wireframe_spec.md#p-111), [P-113](05_wireframe_spec.md#p-113), [P-114](05_wireframe_spec.md#p-114), [P-116](05_wireframe_spec.md#p-116), [P-119](05_wireframe_spec.md#p-119)

**Related API** — [API-018](07_api_documentation.md#api-018), [API-072](07_api_documentation.md#api-072), [API-073](07_api_documentation.md#api-073), [API-074](07_api_documentation.md#api-074), [API-075](07_api_documentation.md#api-075), [API-076](07_api_documentation.md#api-076), [API-077](07_api_documentation.md#api-077), [API-078](07_api_documentation.md#api-078), [API-079](07_api_documentation.md#api-079), [API-080](07_api_documentation.md#api-080), [API-081](07_api_documentation.md#api-081), [API-082](07_api_documentation.md#api-082), [API-083](07_api_documentation.md#api-083), [API-084](07_api_documentation.md#api-084), [API-085](07_api_documentation.md#api-085), [API-086](07_api_documentation.md#api-086), [API-087](07_api_documentation.md#api-087), [API-088](07_api_documentation.md#api-088), [API-089](07_api_documentation.md#api-089), [API-090](07_api_documentation.md#api-090), [API-091](07_api_documentation.md#api-091), [API-092](07_api_documentation.md#api-092), [API-093](07_api_documentation.md#api-093), [API-094](07_api_documentation.md#api-094), [API-095](07_api_documentation.md#api-095), [API-096](07_api_documentation.md#api-096), [API-097](07_api_documentation.md#api-097), [API-098](07_api_documentation.md#api-098), [API-099](07_api_documentation.md#api-099), [API-100](07_api_documentation.md#api-100), [API-101](07_api_documentation.md#api-101), [API-193](07_api_documentation.md#api-193)

### F-04: Product search & discovery

**User story**

As a shopper, I want to filter results so that I can find my size.

**Functional requirements**

- R-04.1: Suggest public matches as the shopper types.
- R-04.2: Search Bangla and English names and filter by size, color, category, price and availability.
- R-04.3: Sort by price, recency or sales and show new arrivals, best sellers and sale lists.

**Acceptance criteria**

- Given a red M and blue L, when I filter for red L, then neither variant matches.
- Given a draft product, when I search its exact title, then the draft stays hidden.

**Dependencies** — F-03

**Wireframe link** — [P-117](05_wireframe_spec.md#p-117)

**Related API** — [API-019](07_api_documentation.md#api-019), [API-020](07_api_documentation.md#api-020)

### F-05: Suppliers, procurement & payables

**User story**

As a buyer, I want to track incoming goods so that I can replenish stock.

**Functional requirements**

- R-05.1: Maintain supplier contacts and purchase histories.
- R-05.2: Create and revise draft purchase orders with SKU, cost and quantity.
- R-05.3: Record partial receipts against outstanding quantities into inspection quarantine and close fully received purchases.
- R-05.4: Record supplier invoices against receipts and accrue liabilities from owned received quantities.
- R-05.5: Track outstanding supplier balances, payment history and credits.
- R-05.6: Record verified supplier payments with references and allocate to open liabilities.
- R-05.7: Review supplier return eligibility by original receipt lot and uncommitted quantity.
- R-05.8: On completed supplier handover remove units and record the corresponding supplier credit, including overpaid credits.

**Acceptance criteria**

- Given ten units ordered, when I receive six, then four remain outstanding.
- Given four outstanding, when I attempt to receive five, then the receipt is rejected.
- Given a supplier invoice for BDT 1000 and a payment of BDT 600, when finance records the payment, then outstanding is BDT 400.
- Given two defective units at BDT 100 each, when an approved purchase return completes, then stock falls by two units in the relevant bucket and supplier liability decreases BDT 200.

**Dependencies** — F-01, F-03

**Wireframe link** — [P-56](05_wireframe_spec.md#p-56), [P-57](05_wireframe_spec.md#p-57), [P-58](05_wireframe_spec.md#p-58), [P-59](05_wireframe_spec.md#p-59), [P-60](05_wireframe_spec.md#p-60), [P-78](05_wireframe_spec.md#p-78), [P-79](05_wireframe_spec.md#p-79), [P-80](05_wireframe_spec.md#p-80)

**Related API** — [API-023](07_api_documentation.md#api-023), [API-102](07_api_documentation.md#api-102), [API-103](07_api_documentation.md#api-103), [API-104](07_api_documentation.md#api-104), [API-105](07_api_documentation.md#api-105), [API-106](07_api_documentation.md#api-106), [API-107](07_api_documentation.md#api-107), [API-108](07_api_documentation.md#api-108), [API-109](07_api_documentation.md#api-109), [API-205](07_api_documentation.md#api-205), [API-206](07_api_documentation.md#api-206), [API-207](07_api_documentation.md#api-207), [API-208](07_api_documentation.md#api-208), [API-209](07_api_documentation.md#api-209), [API-210](07_api_documentation.md#api-210), [API-211](07_api_documentation.md#api-211), [API-212](07_api_documentation.md#api-212), [API-264](07_api_documentation.md#api-264)

### F-06: Inventory & quality control

**User story**

As a stock manager, I want to track sellable units so that I can promise available sizes.

**Functional requirements**

- R-06.1: Track received stock by SKU, warehouse and inspection condition.
- R-06.2: Require reasons for adjustments and record both sides of transfers.
- R-06.3: Reserve units at order submission and release on expiry or cancellation.
- R-06.4: Deduct units at dispatch, track movements and alert at the low threshold.
- R-06.5: Place received stock in quarantine until an authorized inspection accepts or rejects units.
- R-06.6: Record partial inspection results by receipt lot with explicit remaining quantities.
- R-06.7: Move defective units to damaged stock, recording damage from receiving or later operations.
- R-06.8: Record disposal or supplier return of damaged units with cost and reason.
- R-06.9: Allocate actual receipt-lot costs at fulfillment and retain provenance through transfer and restocking.

**Acceptance criteria**

- Given one available unit, when two shoppers reserve concurrently, then exactly one reservation succeeds.
- Given a released hold, when expiry runs again, then stock stays unchanged.
- Given two free units, when I transfer three, then neither warehouse balance changes.
- Given ten quarantined units, when inspection accepts eight and rejects two, then eight become sellable and two remain damaged.
- Given two damaged units, when staff confirm their disposal twice, then the loss and stock decrement occur once.

**Dependencies** — F-03, F-05

**Wireframe link** — [P-31](05_wireframe_spec.md#p-31), [P-32](05_wireframe_spec.md#p-32), [P-33](05_wireframe_spec.md#p-33), [P-34](05_wireframe_spec.md#p-34), [P-59](05_wireframe_spec.md#p-59), [P-61](05_wireframe_spec.md#p-61), [P-62](05_wireframe_spec.md#p-62)

**Related API** — [API-021](07_api_documentation.md#api-021), [API-022](07_api_documentation.md#api-022), [API-110](07_api_documentation.md#api-110), [API-111](07_api_documentation.md#api-111), [API-112](07_api_documentation.md#api-112), [API-113](07_api_documentation.md#api-113), [API-114](07_api_documentation.md#api-114), [API-115](07_api_documentation.md#api-115), [API-116](07_api_documentation.md#api-116), [API-117](07_api_documentation.md#api-117), [API-118](07_api_documentation.md#api-118), [API-213](07_api_documentation.md#api-213), [API-214](07_api_documentation.md#api-214), [API-215](07_api_documentation.md#api-215), [API-216](07_api_documentation.md#api-216), [API-217](07_api_documentation.md#api-217), [API-218](07_api_documentation.md#api-218), [API-263](07_api_documentation.md#api-263)

### F-07: Cart, wishlist & recovery

**User story**

As a shopper, I want to save and change selections so that I can purchase them later.

**Functional requirements**

- R-07.1: Add, remove and update variant quantities in a guest or customer cart.
- R-07.2: Merge guest lines once at login and flag insufficient stock.
- R-07.3: Save favorites for customers and add a selected variant to the cart.
- R-07.4: Detect inactive unconverted carts after a configurable delay.
- R-07.5: Display abandoned cart status and reminder history for authorized staff.
- R-07.6: Send expiring single-use recovery links only to verified contacts with valid purpose-specific consent.
- R-07.7: Restore available items and reprice from current catalog without creating stock holds.

**Acceptance criteria**

- Given matching guest and account lines, when I sign in, then quantities combine once.
- Given a discontinued item, when I open my cart, then the item is flagged and checkout requires removal.
- Given a consenting customer with an inactive cart, when the recovery job runs twice, then one reminder is queued for its configured window.
- Given a recovered garment is now repriced, when the shopper restores the cart, then the new price is shown and requires confirmation.

**Dependencies** — F-03

**Wireframe link** — [P-12](05_wireframe_spec.md#p-12), [P-87](05_wireframe_spec.md#p-87), [P-98](05_wireframe_spec.md#p-98), [P-99](05_wireframe_spec.md#p-99), [P-113](05_wireframe_spec.md#p-113), [P-121](05_wireframe_spec.md#p-121)

**Related API** — [API-024](07_api_documentation.md#api-024), [API-025](07_api_documentation.md#api-025), [API-026](07_api_documentation.md#api-026), [API-027](07_api_documentation.md#api-027), [API-028](07_api_documentation.md#api-028), [API-029](07_api_documentation.md#api-029), [API-030](07_api_documentation.md#api-030), [API-219](07_api_documentation.md#api-219), [API-220](07_api_documentation.md#api-220), [API-221](07_api_documentation.md#api-221)

### F-08: Checkout

**User story**

As a shopper, I want to review a complete quote so that I know what I will pay.

**Functional requirements**

- R-08.1: Accept a saved or inline address and validate coverage.
- R-08.2: Offer eligible delivery and payment methods and coupon entry.
- R-08.3: Show item, discount, delivery, tax and total amounts.
- R-08.4: Require confirmation of a fresh quote before creating an order.

**Acceptance criteria**

- Given an eligible address, when I select delivery, then the total includes the quoted fee.
- Given a changed price, when I submit the old quote, then the store requests confirmation of the new total.

**Dependencies** — F-02, F-06, F-07, F-13

**Wireframe link** — [P-91](05_wireframe_spec.md#p-91)

**Related API** — [API-031](07_api_documentation.md#api-031)

### F-09: Orders, fulfillment & fraud review

**User story**

As a buyer, I want a receipt and timeline so that I can follow delivery.

**Functional requirements**

- R-09.1: Place once per submission, snapshot lines and reserve stock together.
- R-09.2: Confirm eligible orders and allow packing only when risk clearance permits.
- R-09.3: Show history, tracking, status timeline and invoice.
- R-09.4: Expire unpaid orders and allow cancellation before dispatch with refund review if paid.
- R-09.5: Assess online and COD risk against versioned rules at placement.
- R-09.6: Record rule hits and manual review decisions, assigning reason and reviewer.
- R-09.7: Keep flagged orders on a separate dispatch hold until approved or cancelled, including verified paid orders.
- R-09.8: Notify staff of flagged orders without disclosing sensitive scoring to customers.

**Acceptance criteria**

- Given a completed submission, when I retry with the same key, then the original order returns.
- Given a dispatched order, when I request cancellation, then the order stays dispatched.
- Given a flagged COD order, when an operator tries to pack it, then packing is refused until review approval.
- Given a risky paid order is rejected, when finance approves cancellation, then one eligible refund is requested and its hold releases.

**Dependencies** — F-08

**Wireframe link** — [P-18](05_wireframe_spec.md#p-18), [P-29](05_wireframe_spec.md#p-29), [P-30](05_wireframe_spec.md#p-30), [P-39](05_wireframe_spec.md#p-39), [P-40](05_wireframe_spec.md#p-40), [P-41](05_wireframe_spec.md#p-41), [P-91](05_wireframe_spec.md#p-91), [P-92](05_wireframe_spec.md#p-92), [P-95](05_wireframe_spec.md#p-95), [P-125](05_wireframe_spec.md#p-125), [P-126](05_wireframe_spec.md#p-126), [P-127](05_wireframe_spec.md#p-127), [P-135](05_wireframe_spec.md#p-135)

**Related API** — [API-032](07_api_documentation.md#api-032), [API-033](07_api_documentation.md#api-033), [API-034](07_api_documentation.md#api-034), [API-035](07_api_documentation.md#api-035), [API-036](07_api_documentation.md#api-036), [API-119](07_api_documentation.md#api-119), [API-120](07_api_documentation.md#api-120), [API-181](07_api_documentation.md#api-181), [API-195](07_api_documentation.md#api-195), [API-222](07_api_documentation.md#api-222), [API-223](07_api_documentation.md#api-223), [API-224](07_api_documentation.md#api-224), [API-225](07_api_documentation.md#api-225), [API-226](07_api_documentation.md#api-226), [API-227](07_api_documentation.md#api-227)

### F-10: Payments & COD settlement

**User story**

As a payments operator, I want verified collections so that I can reconcile receipts.

**Functional requirements**

- R-10.1: Offer COD and configured bKash or SSLCommerz checkout.
- R-10.2: Verify gateway references, amount, order and BDT before accepting payment.
- R-10.3: Record attempts, handle callbacks once and reconcile online settlements and detailed courier COD batches.
- R-10.4: Route unmatched or late funds to review.
- R-10.5: Import or record a courier settlement batch with unique reference, gross, fee and net.
- R-10.6: Match each courier line to one delivered COD collection and tracking reference.
- R-10.7: Keep missing or mismatched amounts in review and never count a batch as revenue.
- R-10.8: Schedule bounded reconciliation of unmatched lines and expose history and totals.

**Acceptance criteria**

- Given a matching verified transaction, when the callback arrives twice, then one payment is recorded.
- Given a different amount, when the callback arrives, then the order remains unconfirmed for online payment.
- Given two COD orders each BDT 500 and a courier fee of BDT 50, when the batch is matched, then gross is BDT 1000 and net BDT 950 with both collections matched once.
- Given an already matched payout, when the same line is imported again, then no second match is created.

**Dependencies** — F-09

**Wireframe link** — [P-42](05_wireframe_spec.md#p-42), [P-43](05_wireframe_spec.md#p-43), [P-44](05_wireframe_spec.md#p-44), [P-45](05_wireframe_spec.md#p-45), [P-93](05_wireframe_spec.md#p-93), [P-94](05_wireframe_spec.md#p-94), [P-95](05_wireframe_spec.md#p-95)

**Related API** — [API-037](07_api_documentation.md#api-037), [API-038](07_api_documentation.md#api-038), [API-039](07_api_documentation.md#api-039), [API-040](07_api_documentation.md#api-040), [API-121](07_api_documentation.md#api-121), [API-122](07_api_documentation.md#api-122), [API-182](07_api_documentation.md#api-182), [API-199](07_api_documentation.md#api-199), [API-228](07_api_documentation.md#api-228), [API-229](07_api_documentation.md#api-229), [API-230](07_api_documentation.md#api-230), [API-231](07_api_documentation.md#api-231)

### F-11: Shipping & delivery

**User story**

As a dispatcher, I want tracking references so that I can resolve delivery failures.

**Functional requirements**

- R-11.1: Configure zones, methods and location charges.
- R-11.2: Book eligible parcels through Pathao, Steadfast or REDX.
- R-11.3: Track verified updates and handle failed delivery, retry and return to origin.

**Acceptance criteria**

- Given a packed order, when the courier accepts handover, then the timeline shows dispatch.
- Given a failed delivery, when the courier starts RTO, then stock remains unavailable until inspection.

**Dependencies** — F-09, F-10

**Wireframe link** — [P-39](05_wireframe_spec.md#p-39), [P-73](05_wireframe_spec.md#p-73), [P-74](05_wireframe_spec.md#p-74), [P-75](05_wireframe_spec.md#p-75), [P-76](05_wireframe_spec.md#p-76), [P-91](05_wireframe_spec.md#p-91)

**Related API** — [API-041](07_api_documentation.md#api-041), [API-123](07_api_documentation.md#api-123), [API-124](07_api_documentation.md#api-124), [API-125](07_api_documentation.md#api-125), [API-126](07_api_documentation.md#api-126), [API-127](07_api_documentation.md#api-127), [API-128](07_api_documentation.md#api-128), [API-129](07_api_documentation.md#api-129), [API-130](07_api_documentation.md#api-130), [API-131](07_api_documentation.md#api-131), [API-132](07_api_documentation.md#api-132), [API-133](07_api_documentation.md#api-133), [API-134](07_api_documentation.md#api-134), [API-183](07_api_documentation.md#api-183), [API-197](07_api_documentation.md#api-197)

### F-12: Returns, refunds, exchanges & support

**User story**

As a customer, I want to replace a poor fit so that I can keep the style.

**Functional requirements**

- R-12.1: Check delivered quantity, policy window and exclusions.
- R-12.2: Review and approve or reject return and size or color exchange requests.
- R-12.3: Inspect received units and reserve the replacement or approve a refund.
- R-12.4: Track processing and prevent duplicate or excess refunds.
- R-12.5: Allow signed-in customers to open tickets and review their own conversations.
- R-12.6: Assign tickets to authorized staff and record replies, status changes and notifications.
- R-12.7: Filter staff ticket lists by state and assignee and enforce owner or staff grant on every message.

**Acceptance criteria**

- Given a qualifying return, when staff accept a sellable unit, then stock increases once.
- Given a fully refunded line, when staff request another refund, then the second refund is refused.
- Given a buyer opens a ticket, when staff reply and resolve it, then the conversation and status are visible to the buyer.
- Given a different customer, when they try the ticket ID, then the conversation is inaccessible.

**Dependencies** — F-11

**Wireframe link** — [P-22](05_wireframe_spec.md#p-22), [P-23](05_wireframe_spec.md#p-23), [P-39](05_wireframe_spec.md#p-39), [P-63](05_wireframe_spec.md#p-63), [P-64](05_wireframe_spec.md#p-64), [P-65](05_wireframe_spec.md#p-65), [P-81](05_wireframe_spec.md#p-81), [P-82](05_wireframe_spec.md#p-82), [P-123](05_wireframe_spec.md#p-123), [P-125](05_wireframe_spec.md#p-125), [P-131](05_wireframe_spec.md#p-131), [P-134](05_wireframe_spec.md#p-134), [P-135](05_wireframe_spec.md#p-135), [P-136](05_wireframe_spec.md#p-136)

**Related API** — [API-042](07_api_documentation.md#api-042), [API-043](07_api_documentation.md#api-043), [API-044](07_api_documentation.md#api-044), [API-135](07_api_documentation.md#api-135), [API-136](07_api_documentation.md#api-136), [API-137](07_api_documentation.md#api-137), [API-138](07_api_documentation.md#api-138), [API-139](07_api_documentation.md#api-139), [API-140](07_api_documentation.md#api-140), [API-184](07_api_documentation.md#api-184), [API-185](07_api_documentation.md#api-185), [API-186](07_api_documentation.md#api-186), [API-188](07_api_documentation.md#api-188), [API-189](07_api_documentation.md#api-189), [API-190](07_api_documentation.md#api-190), [API-201](07_api_documentation.md#api-201), [API-202](07_api_documentation.md#api-202), [API-232](07_api_documentation.md#api-232), [API-233](07_api_documentation.md#api-233), [API-234](07_api_documentation.md#api-234), [API-235](07_api_documentation.md#api-235), [API-236](07_api_documentation.md#api-236), [API-237](07_api_documentation.md#api-237), [API-238](07_api_documentation.md#api-238), [API-239](07_api_documentation.md#api-239)

### F-13: Pricing & offers

**User story**

As a merchandiser, I want to schedule prices so that buyers see accurate offers.

**Functional requirements**

- R-13.1: Maintain variant regular and sale prices and perform bulk changes.
- R-13.2: Configure campaign windows, coupon rules, redemption limits and tax rates.
- R-13.3: Recalculate eligible discounts and record redemptions at order placement.

**Acceptance criteria**

- Given an expired coupon, when I apply it, then the quote excludes the discount.
- Given one redemption left, when two orders compete, then only one receives the discount.

**Dependencies** — F-03

**Wireframe link** — [P-15](05_wireframe_spec.md#p-15), [P-47](05_wireframe_spec.md#p-47), [P-55](05_wireframe_spec.md#p-55), [P-83](05_wireframe_spec.md#p-83)

**Related API** — [API-141](07_api_documentation.md#api-141), [API-142](07_api_documentation.md#api-142), [API-143](07_api_documentation.md#api-143), [API-144](07_api_documentation.md#api-144), [API-145](07_api_documentation.md#api-145), [API-146](07_api_documentation.md#api-146), [API-147](07_api_documentation.md#api-147), [API-148](07_api_documentation.md#api-148), [API-149](07_api_documentation.md#api-149), [API-150](07_api_documentation.md#api-150), [API-151](07_api_documentation.md#api-151), [API-152](07_api_documentation.md#api-152), [API-153](07_api_documentation.md#api-153), [API-154](07_api_documentation.md#api-154), [API-155](07_api_documentation.md#api-155), [API-156](07_api_documentation.md#api-156), [API-194](07_api_documentation.md#api-194)

### F-14: Media & merchandising

**User story**

As an editor, I want to link outfits to products so that shoppers can buy a look.

**Functional requirements**

- R-14.1: Validate and optimize uploads and select images from the library.
- R-14.2: Order product galleries and homepage slides.
- R-14.3: Publish lookbooks with linked products and featured categories or collections.

**Acceptance criteria**

- Given an active lookbook, when I select a published garment, then its detail page opens.
- Given an invalid image, when I upload it, then no public asset is created.

**Dependencies** — F-03

**Wireframe link** — [P-11](05_wireframe_spec.md#p-11), [P-36](05_wireframe_spec.md#p-36), [P-37](05_wireframe_spec.md#p-37), [P-50](05_wireframe_spec.md#p-50), [P-107](05_wireframe_spec.md#p-107), [P-108](05_wireframe_spec.md#p-108), [P-110](05_wireframe_spec.md#p-110), [P-111](05_wireframe_spec.md#p-111)

**Related API** — [API-157](07_api_documentation.md#api-157), [API-158](07_api_documentation.md#api-158), [API-159](07_api_documentation.md#api-159), [API-160](07_api_documentation.md#api-160), [API-161](07_api_documentation.md#api-161), [API-162](07_api_documentation.md#api-162), [API-163](07_api_documentation.md#api-163), [API-164](07_api_documentation.md#api-164), [API-165](07_api_documentation.md#api-165), [API-166](07_api_documentation.md#api-166), [API-167](07_api_documentation.md#api-167), [API-168](07_api_documentation.md#api-168), [API-169](07_api_documentation.md#api-169), [API-170](07_api_documentation.md#api-170)

### F-15: Reviews & ratings

**User story**

As a customer, I want to rate a purchase so that others can assess the fit.

**Functional requirements**

- R-15.1: Allow a verified buyer to create and edit one review per delivered line.
- R-15.2: Moderate new and edited reviews and show approved ratings and personal history.

**Acceptance criteria**

- Given a pending review, when staff approve it, then the public average includes it.
- Given an undelivered order, when I submit a rating, then the store rejects it.

**Dependencies** — F-09

**Wireframe link** — [P-66](05_wireframe_spec.md#p-66), [P-113](05_wireframe_spec.md#p-113), [P-125](05_wireframe_spec.md#p-125), [P-132](05_wireframe_spec.md#p-132)

**Related API** — [API-045](07_api_documentation.md#api-045), [API-046](07_api_documentation.md#api-046), [API-171](07_api_documentation.md#api-171), [API-172](07_api_documentation.md#api-172), [API-173](07_api_documentation.md#api-173), [API-187](07_api_documentation.md#api-187), [API-191](07_api_documentation.md#api-191)

### F-16: Notifications

**User story**

As a customer, I want order updates so that I know when to expect delivery.

**Functional requirements**

- R-16.1: Manage email, SMS and in-app preferences.
- R-16.2: Send welcome, verification, reset, order, cancellation, payment, shipping, delivery, exchange and refund notices.
- R-16.3: Deliver low-stock alerts to staff and retry failed sends.

**Acceptance criteria**

- Given a shipped order, when the event replays, then no second inbox entry appears.
- Given an unavailable mail service, when an order completes, then the order persists for notification retry.

**Dependencies** — F-01

**Wireframe link** — [P-38](05_wireframe_spec.md#p-38), [P-124](05_wireframe_spec.md#p-124), [P-133](05_wireframe_spec.md#p-133)

**Related API** — [API-047](07_api_documentation.md#api-047), [API-048](07_api_documentation.md#api-048), [API-192](07_api_documentation.md#api-192), [API-198](07_api_documentation.md#api-198)

### F-17: Analytics & reports

**User story**

As a manager, I want dated reports so that I can compare demand and revenue.

**Functional requirements**

- R-17.1: Show recent orders, top products and customer totals.
- R-17.2: Chart sales, orders, revenue and conversion by local date.
- R-17.3: Deduct successful refunds and exclude duplicate callbacks.

**Acceptance criteria**

- Given one paid order of BDT 900, when a BDT 100 refund succeeds, then net receipts show BDT 800.
- Given zero visits, when I view conversion, then the chart shows unavailable.

**Dependencies** — F-09, F-10

**Wireframe link** — [P-01](05_wireframe_spec.md#p-01), [P-03](05_wireframe_spec.md#p-03), [P-05](05_wireframe_spec.md#p-05), [P-18](05_wireframe_spec.md#p-18), [P-111](05_wireframe_spec.md#p-111)

**Related API** — [API-049](07_api_documentation.md#api-049), [API-050](07_api_documentation.md#api-050)

### F-18: Settings, audit & recovery

**User story**

As an administrator, I want traceable changes so that I can investigate mistakes.

**Functional requirements**

- R-18.1: Manage public store details and policy content separately from protected settings.
- R-18.2: Record privileged actions with actor, target and time.
- R-18.3: Expose safe health status and restrict readiness.
- R-18.4: Schedule encrypted database backups and verify artifact integrity and recoverability.
- R-18.5: Provide restricted backup and restore drill history without exposing credentials or downloadable production dumps.
- R-18.6: Run restoration using internal tooling on an isolated target, then reconcile financial, stock and external effects before writes resume.

**Acceptance criteria**

- Given an authorized policy change, when I save it, then an audit entry identifies the editor.
- Given a public visitor, when they request audit history, then access is denied.
- Given a simulated database outage, when the latest verified backup is restored into isolation, then stock, outstanding payables and financial events reconcile before release.

**Dependencies** — F-01

**Wireframe link** — [P-07](05_wireframe_spec.md#p-07), [P-68](05_wireframe_spec.md#p-68), [P-69](05_wireframe_spec.md#p-69), [P-70](05_wireframe_spec.md#p-70), [P-71](05_wireframe_spec.md#p-71), [P-72](05_wireframe_spec.md#p-72), [P-96](05_wireframe_spec.md#p-96), [P-104](05_wireframe_spec.md#p-104), [P-105](05_wireframe_spec.md#p-105), [P-106](05_wireframe_spec.md#p-106), [P-112](05_wireframe_spec.md#p-112), [P-115](05_wireframe_spec.md#p-115), [P-118](05_wireframe_spec.md#p-118), [P-120](05_wireframe_spec.md#p-120)

**Related API** — [API-051](07_api_documentation.md#api-051), [API-052](07_api_documentation.md#api-052), [API-174](07_api_documentation.md#api-174), [API-175](07_api_documentation.md#api-175), [API-176](07_api_documentation.md#api-176), [API-177](07_api_documentation.md#api-177), [API-178](07_api_documentation.md#api-178), [API-179](07_api_documentation.md#api-179), [API-180](07_api_documentation.md#api-180), [API-249](07_api_documentation.md#api-249)

### F-19: Storefront & admin experience

**User story**

As a shopper, I want Bangla and English pages so that I can shop in my preferred language.

**Functional requirements**

- R-19.1: Support responsive layouts, language selection and light or dark themes.
- R-19.2: Publish help, contact, about, terms, privacy and service policies.
- R-19.3: Expose localized catalog metadata and a sitemap and restrict staff navigation by grants.

**Acceptance criteria**

- Given a product page, when I switch language, then the same garment remains selected.
- Given a customer, when I follow an admin link, then staff data stays hidden.

**Dependencies** — F-01, F-03

**Wireframe link** — [P-09](05_wireframe_spec.md#p-09), [P-19](05_wireframe_spec.md#p-19), [P-20](05_wireframe_spec.md#p-20), [P-21](05_wireframe_spec.md#p-21), [P-54](05_wireframe_spec.md#p-54), [P-96](05_wireframe_spec.md#p-96), [P-104](05_wireframe_spec.md#p-104), [P-106](05_wireframe_spec.md#p-106), [P-111](05_wireframe_spec.md#p-111), [P-133](05_wireframe_spec.md#p-133)

**Related API** — [API-200](07_api_documentation.md#api-200), [API-204](07_api_documentation.md#api-204)

### F-20: Finance, expenses & profitability

**User story**

As a finance operator, I want to trace costs and income to source events so that I can evaluate store profitability.

**Functional requirements**

- R-20.1: Maintain receipt-lot purchase costs and inventory valuation by condition and location.
- R-20.2: Record immutable operational revenue and COGS events at verified delivery using allocated costs and reverse eligible amounts on refunds and sellable returns.
- R-20.3: Recognize damage and disposal cost once, distinguish stock transfer, purchase and payable settlement from operating expense.
- R-20.4: Maintain expense categories, draft and posted expense records, corrections, date-range filters and history.
- R-20.5: Report net merchandise and shipping revenue, COGS, gross profit, operational expenses, stock losses, gateway and courier fees and resulting operating profit by local date.
- R-20.6: Trace every financial event to a unique purchase, shipment, refund, expense or settlement action, including compensating corrections.

**Acceptance criteria**

- Given two delivered units priced BDT 500 each with BDT 300 cost per unit, when finance runs the merchandise report, then net merchandise revenue is BDT 1000 and COGS BDT 600.
- Given a BDT 200 posted operating expense, when the report refreshes, then operating profit decreases by BDT 200 without changing COGS.
- Given one BDT 300 unit is returned sellable and credited BDT 500, when the refund and restock are posted, then net revenue falls BDT 500 and COGS reverses BDT 300 once.
- Given a posted expense is corrected, when finance submits a replacement with reason, then the original remains visible alongside its reversal and correction.

**Dependencies** — F-05, F-06, F-09, F-10, F-12

**Wireframe link** — [P-02](05_wireframe_spec.md#p-02), [P-04](05_wireframe_spec.md#p-04), [P-18](05_wireframe_spec.md#p-18), [P-24](05_wireframe_spec.md#p-24), [P-25](05_wireframe_spec.md#p-25), [P-26](05_wireframe_spec.md#p-26), [P-27](05_wireframe_spec.md#p-27), [P-28](05_wireframe_spec.md#p-28)

**Related API** — [API-250](07_api_documentation.md#api-250), [API-251](07_api_documentation.md#api-251), [API-252](07_api_documentation.md#api-252), [API-253](07_api_documentation.md#api-253), [API-254](07_api_documentation.md#api-254), [API-255](07_api_documentation.md#api-255), [API-256](07_api_documentation.md#api-256), [API-257](07_api_documentation.md#api-257), [API-258](07_api_documentation.md#api-258), [API-259](07_api_documentation.md#api-259), [API-260](07_api_documentation.md#api-260), [API-261](07_api_documentation.md#api-261), [API-262](07_api_documentation.md#api-262), [API-265](07_api_documentation.md#api-265)

## 3. Non-functional Requirements

| Area | Requirement | Measure |
| --- | --- | --- |
| Performance | Load product details promptly | Proposed mobile LCP ≤ 2.5 s at p75 |
| Security | Protect private actions and sessions | All applicable DOC-12 launch controls verified |
| Responsive | Keep checkout usable at narrow widths | No clipped actions at 320, 768 and 1280 px |
| Accessibility | Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) | Manual keyboard and automated checks plus review of applicable criteria |
| Browser support | Cover Chrome, Firefox, Safari and Edge | Critical flows pass on current stable desktop builds, iOS Safari and Android Chrome |
| Integrity | One allocation and collection per eligible purchase | Zero oversells or duplicate credits in concurrency and replay tests |
| Recovery | Restore orders before reopening writes | Pass isolated restore and provider reconciliation drill |

## 4. MVP Boundary

The release covers F-01 through F-20. Block launch if staff cannot receive and inspect stock, shoppers cannot order a serviceable SKU, balances diverge, access checks fail, or a confirmed order cannot complete delivery and after-sales handling. Require a tested delivery route and a verified collection path. Also verify supplier balances, cost postings, COD statements, risk clearance, consent and backup recovery before enabling live operations. Keep unverified providers disabled.

## 5. Backlog (v2 / v3)

| Idea | Why later | Revisit when |
| --- | --- | --- |
| Optional Stripe activation | Merchant eligibility is unknown | Contract and settlement support confirmed |
| Dedicated Meilisearch deployment | PostgreSQL search is the proposed starting point | Measured queries fail relevance or latency targets |

## 6. Open Questions

| # | Question | Owner | Decision date |
| --- | --- | --- | --- |
| 1 | Which zones, methods, delivery fees and COD limits apply? | Nirob | Pending |
| 2 | How long may an unpaid order hold stock? | Nirob | Deployment configuration via `STOCK_HOLD_SECONDS`; production value pending |
| 3 | What tax, rounding and promotion stacking rules apply? | Nirob | Pending |
| 4 | Which return periods, exclusions, shipping credits and exchange charges apply? | Nirob | Pending |
| 5 | Which providers, staff grants and refund approval limits go live? | Nirob | [Staff grant allocation defined](12_security_note.md#release-staff-permissions). Production assignments, provider activation and refund limits remain release decisions. |
| 6 | What data retention periods and recovery objectives apply? | Nirob | [Retention schedule defined](12_security_note.md#release-retention-schedule). Recovery targets await the isolated rehearsal. |
| 7 | Which inspection criteria, supplier invoice matching and return-credit policies apply? | Nirob | Pending |
| 8 | Confirm FIFO costing, operating revenue recognition, fee allocation and expense classifications. | Nirob | Pending |
| 9 | Which COD risk thresholds and manual review limits apply? | Nirob | Delegated v1: configurable, disabled-by-default rules; final COD RTO events on the verified account, 90-day default window; explicit operator activation and manual review for insufficient evidence. Review queue follows T-080. |
| 10 | What cart inactivity window, reminder cap and consent policy apply? | Project owner | 24 hours of inactivity, one reminder per episode and one per customer per seven days. Verified email, enabled email preference and current-policy opt-in required. Links expire after 24 hours. |

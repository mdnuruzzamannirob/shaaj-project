# 05. Wireframe Specification

| Field | Value |
| --- | --- |
| Document ID | DOC-05 |
| Phase | Design |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Tool & Links

Low-fidelity Markdown specifications and Mermaid navigation. Each inventory link opens the corresponding specification. No external design file is required. Store routes use bn or en. Admin paths are proposed on the separate staff origin. Owner means an account session or scoped guest proof. Staff views enforce each linked API grant.

## 2. Page Inventory

| ID | Page | Route | Access | Linked feature | Wireframe link | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P-01 | Admin · Customer Report | `/customer-report` | Staff | F-17 | [Spec](#p-01) | Draft |
| P-02 | Admin · Expense Report | `/expense-report` | Staff | F-20 | [Spec](#p-02) | Draft |
| P-03 | Admin · Product Report | `/product-report` | Staff | F-17 | [Spec](#p-03) | Draft |
| P-04 | Admin · Profit Loss Report | `/profit-loss-report` | Staff | F-20 | [Spec](#p-04) | Draft |
| P-05 | Admin · Sales Report | `/sales-report` | Staff | F-17 | [Spec](#p-05) | Draft |
| P-06 | Admin · Attributes | `/attributes` | Staff | F-03 | [Spec](#p-06) | Draft |
| P-07 | Admin · Audit Logs | `/audit-logs` | Staff | F-18 | [Spec](#p-07) | Draft |
| P-08 | Admin · Forgot Password | `/forgot-password` | Public | F-01 | [Spec](#p-08) | Draft |
| P-09 | Admin · Login | `/login` | Public | F-01, F-19 | [Spec](#p-09) | Draft |
| P-10 | Admin · Reset Password | `/reset-password` | Public | F-01 | [Spec](#p-10) | Draft |
| P-11 | Admin · Banners | `/banners` | Staff | F-14 | [Spec](#p-11) | Draft |
| P-12 | Admin · Abandoned Carts | `/abandoned-carts` | Staff | F-07 | [Spec](#p-12) | Draft |
| P-13 | Admin · Categories | `/categories` | Staff | F-03 | [Spec](#p-13) | Draft |
| P-14 | Admin · Collections | `/collections` | Staff | F-03 | [Spec](#p-14) | Draft |
| P-15 | Admin · Coupons | `/coupons` | Staff | F-13 | [Spec](#p-15) | Draft |
| P-16 | Admin · Customer Details | `/customers/:id` | Staff | F-02 | [Spec](#p-16) | Draft |
| P-17 | Admin · Customers | `/customers` | Staff | F-02 | [Spec](#p-17) | Draft |
| P-18 | Admin · Dashboard | `/` | Staff | F-09, F-17, F-20 | [Spec](#p-18) | Draft |
| P-19 | Admin · Forbidden | `/forbidden` | Public | F-19 | [Spec](#p-19) | Draft |
| P-20 | Admin · Not Found | `/not-found` | Public | F-19 | [Spec](#p-20) | Draft |
| P-21 | Admin · Server Error | `/server-error` | Public | F-19 | [Spec](#p-21) | Draft |
| P-22 | Admin · Exchange Details | `/exchanges/:id` | Staff | F-12 | [Spec](#p-22) | Draft |
| P-23 | Admin · Exchanges | `/exchanges` | Staff | F-12 | [Spec](#p-23) | Draft |
| P-24 | Admin · Expense Categories | `/expense-categories` | Staff | F-20 | [Spec](#p-24) | Draft |
| P-25 | Admin · Expenses | `/expenses` | Staff | F-20 | [Spec](#p-25) | Draft |
| P-26 | Admin · COGS Report | `/cogs-report` | Staff | F-20 | [Spec](#p-26) | Draft |
| P-27 | Admin · Finance Overview | `/finance-overview` | Staff | F-20 | [Spec](#p-27) | Draft |
| P-28 | Admin · Profit Loss | `/profit-loss` | Staff | F-20 | [Spec](#p-28) | Draft |
| P-29 | Admin · Risk Reviews | `/risk-reviews` | Staff | F-09 | [Spec](#p-29) | Draft |
| P-30 | Admin · Risk Rules | `/risk-rules` | Staff | F-09 | [Spec](#p-30) | Draft |
| P-31 | Admin · Damaged Stock | `/damaged-stock` | Staff | F-06 | [Spec](#p-31) | Draft |
| P-32 | Admin · Inventory | `/inventory` | Staff | F-06 | [Spec](#p-32) | Draft |
| P-33 | Admin · Stock Movements | `/stock-movements` | Staff | F-06 | [Spec](#p-33) | Draft |
| P-34 | Admin · Warehouses | `/warehouses` | Staff | F-06 | [Spec](#p-34) | Draft |
| P-35 | Admin · Locations | `/locations` | Staff | F-02 | [Spec](#p-35) | Draft |
| P-36 | Admin · Lookbooks | `/lookbooks` | Staff | F-14 | [Spec](#p-36) | Draft |
| P-37 | Admin · Media Library | `/media-library` | Staff | F-14 | [Spec](#p-37) | Draft |
| P-38 | Admin · Notifications | `/notifications` | Staff | F-16 | [Spec](#p-38) | Draft |
| P-39 | Admin · Order Details | `/orders/:id` | Staff | F-09, F-11, F-12 | [Spec](#p-39) | Draft |
| P-40 | Admin · Order Invoice | `/orders/:id/invoice` | Staff | F-09 | [Spec](#p-40) | Draft |
| P-41 | Admin · Orders | `/orders` | Staff | F-09 | [Spec](#p-41) | Draft |
| P-42 | Admin · COD Reconciliation | `/cod-reconciliation` | Staff | F-10 | [Spec](#p-42) | Draft |
| P-43 | Admin · COD Settlement | `/cod-settlement` | Staff | F-10 | [Spec](#p-43) | Draft |
| P-44 | Admin · Payment Details | `/payments/:id` | Staff | F-10 | [Spec](#p-44) | Draft |
| P-45 | Admin · Payments | `/payments` | Staff | F-10 | [Spec](#p-45) | Draft |
| P-46 | Admin · Permissions | `/permissions` | Staff | F-01 | [Spec](#p-46) | Draft |
| P-47 | Admin · Pricing | `/pricing` | Staff | F-13 | [Spec](#p-47) | Draft |
| P-48 | Admin · Consent Records | `/consent-records` | Staff | F-02 | [Spec](#p-48) | Draft |
| P-49 | Admin · Privacy Requests | `/privacy-requests` | Staff | F-02 | [Spec](#p-49) | Draft |
| P-50 | Admin · Create Product | `/products/new` | Staff | F-03, F-14 | [Spec](#p-50) | Draft |
| P-51 | Admin · Edit Product | `/products/:id/edit` | Staff | F-03 | [Spec](#p-51) | Draft |
| P-52 | Admin · Product Details | `/products/:id` | Staff | F-03 | [Spec](#p-52) | Draft |
| P-53 | Admin · Products | `/products` | Staff | F-03 | [Spec](#p-53) | Draft |
| P-54 | Admin · Profile | `/profile` | Staff | F-01, F-19 | [Spec](#p-54) | Draft |
| P-55 | Admin · Promotions | `/promotions` | Staff | F-13 | [Spec](#p-55) | Draft |
| P-56 | Admin · Purchase Return Details | `/purchase-returns/:id` | Staff | F-05 | [Spec](#p-56) | Draft |
| P-57 | Admin · Purchase Returns | `/purchase-returns` | Staff | F-05 | [Spec](#p-57) | Draft |
| P-58 | Admin · Create Purchase | `/purchases/new` | Staff | F-05 | [Spec](#p-58) | Draft |
| P-59 | Admin · Purchase Details | `/purchases/:id` | Staff | F-05, F-06 | [Spec](#p-59) | Draft |
| P-60 | Admin · Purchases | `/purchases` | Staff | F-05 | [Spec](#p-60) | Draft |
| P-61 | Admin · Inspection Details | `/quality-control/:id` | Staff | F-06 | [Spec](#p-61) | Draft |
| P-62 | Admin · Quality Control | `/quality-control` | Staff | F-06 | [Spec](#p-62) | Draft |
| P-63 | Admin · Refunds | `/refunds` | Staff | F-12 | [Spec](#p-63) | Draft |
| P-64 | Admin · Return Details | `/returns/:id` | Staff | F-12 | [Spec](#p-64) | Draft |
| P-65 | Admin · Returns | `/returns` | Staff | F-12 | [Spec](#p-65) | Draft |
| P-66 | Admin · Reviews | `/reviews` | Staff | F-15 | [Spec](#p-66) | Draft |
| P-67 | Admin · Roles | `/roles` | Staff | F-01 | [Spec](#p-67) | Draft |
| P-68 | Admin · Backup Recovery | `/backup-recovery` | Staff | F-18 | [Spec](#p-68) | Draft |
| P-69 | Admin · General Settings | `/general-settings` | Staff | F-18 | [Spec](#p-69) | Draft |
| P-70 | Admin · Notification Settings | `/notification-settings` | Staff | F-18 | [Spec](#p-70) | Draft |
| P-71 | Admin · Payment Settings | `/payment-settings` | Staff | F-18 | [Spec](#p-71) | Draft |
| P-72 | Admin · Shipping Settings | `/shipping-settings` | Staff | F-18 | [Spec](#p-72) | Draft |
| P-73 | Admin · Return To Origin | `/return-to-origin` | Staff | F-11 | [Spec](#p-73) | Draft |
| P-74 | Admin · Shipments | `/shipments` | Staff | F-11 | [Spec](#p-74) | Draft |
| P-75 | Admin · Shipping Methods | `/shipping-methods` | Staff | F-11 | [Spec](#p-75) | Draft |
| P-76 | Admin · Shipping Zones | `/shipping-zones` | Staff | F-11 | [Spec](#p-76) | Draft |
| P-77 | Admin · Size Guides | `/size-guides` | Staff | F-03 | [Spec](#p-77) | Draft |
| P-78 | Admin · Supplier Payables | `/supplier-payables` | Staff | F-05 | [Spec](#p-78) | Draft |
| P-79 | Admin · Supplier Payment History | `/supplier-payment-history` | Staff | F-05 | [Spec](#p-79) | Draft |
| P-80 | Admin · Suppliers | `/suppliers` | Staff | F-05 | [Spec](#p-80) | Draft |
| P-81 | Admin · Support Tickets | `/support-tickets` | Staff | F-12 | [Spec](#p-81) | Draft |
| P-82 | Admin · Ticket Details | `/support-tickets/:id` | Staff | F-12 | [Spec](#p-82) | Draft |
| P-83 | Admin · Taxes | `/taxes` | Staff | F-13 | [Spec](#p-83) | Draft |
| P-84 | Admin · Users | `/users` | Staff | F-01 | [Spec](#p-84) | Draft |
| P-85 | Admin · Variants | `/variants` | Staff | F-03 | [Spec](#p-85) | Draft |
| P-86 | Forgot Password | `/{locale}/forgot-password` | Public | F-01 | [Spec](#p-86) | Draft |
| P-87 | Login | `/{locale}/login` | Public | F-01, F-07 | [Spec](#p-87) | Draft |
| P-88 | Register | `/{locale}/register` | Public | F-01 | [Spec](#p-88) | Draft |
| P-89 | Reset Password | `/{locale}/reset-password` | Public | F-01 | [Spec](#p-89) | Draft |
| P-90 | Verify Email | `/{locale}/verify-email` | Public | F-01 | [Spec](#p-90) | Draft |
| P-91 | Checkout | `/{locale}/checkout` | Public | F-02, F-08, F-09, F-11 | [Spec](#p-91) | Draft |
| P-92 | Order Success | `/{locale}/order-success` | Owner | F-09 | [Spec](#p-92) | Draft |
| P-93 | Payment · Failed | `/{locale}/payment/failed` | Owner | F-10 | [Spec](#p-93) | Draft |
| P-94 | Payment | `/{locale}/payment` | Owner | F-10 | [Spec](#p-94) | Draft |
| P-95 | Payment · Success | `/{locale}/payment/success` | Owner | F-09, F-10 | [Spec](#p-95) | Draft |
| P-96 | About | `/{locale}/about` | Public | F-18, F-19 | [Spec](#p-96) | Draft |
| P-97 | Best Sellers | `/{locale}/best-sellers` | Public | F-03 | [Spec](#p-97) | Draft |
| P-98 | Cart | `/{locale}/cart` | Public | F-07 | [Spec](#p-98) | Draft |
| P-99 | Cart · Recover | `/{locale}/cart/recover` | Public | F-07 | [Spec](#p-99) | Draft |
| P-100 | Categories · [Slug] | `/{locale}/categories/{slug}` | Public | F-03 | [Spec](#p-100) | Draft |
| P-101 | Categories | `/{locale}/categories` | Public | F-03 | [Spec](#p-101) | Draft |
| P-102 | Collections · [Slug] | `/{locale}/collections/{slug}` | Public | F-03 | [Spec](#p-102) | Draft |
| P-103 | Collections | `/{locale}/collections` | Public | F-03 | [Spec](#p-103) | Draft |
| P-104 | Contact | `/{locale}/contact` | Public | F-18, F-19 | [Spec](#p-104) | Draft |
| P-105 | Exchange Policy | `/{locale}/exchange-policy` | Public | F-18 | [Spec](#p-105) | Draft |
| P-106 | Faq | `/{locale}/faq` | Public | F-18, F-19 | [Spec](#p-106) | Draft |
| P-107 | Lookbooks · [Slug] | `/{locale}/lookbooks/{slug}` | Public | F-14 | [Spec](#p-107) | Draft |
| P-108 | Lookbooks | `/{locale}/lookbooks` | Public | F-14 | [Spec](#p-108) | Draft |
| P-109 | New Arrivals | `/{locale}/new-arrivals` | Public | F-03 | [Spec](#p-109) | Draft |
| P-110 | Offers | `/{locale}/offers` | Public | F-03, F-14 | [Spec](#p-110) | Draft |
| P-111 | Home | `/{locale}` | Public | F-03, F-14, F-17, F-19 | [Spec](#p-111) | Draft |
| P-112 | Privacy Policy | `/{locale}/privacy-policy` | Public | F-18 | [Spec](#p-112) | Draft |
| P-113 | Products · [Slug] | `/{locale}/products/{slug}` | Public | F-03, F-07, F-15 | [Spec](#p-113) | Draft |
| P-114 | Products | `/{locale}/products` | Public | F-03 | [Spec](#p-114) | Draft |
| P-115 | Return Policy | `/{locale}/return-policy` | Public | F-18 | [Spec](#p-115) | Draft |
| P-116 | Sale | `/{locale}/sale` | Public | F-03 | [Spec](#p-116) | Draft |
| P-117 | Search | `/{locale}/search` | Public | F-04 | [Spec](#p-117) | Draft |
| P-118 | Shipping Policy | `/{locale}/shipping-policy` | Public | F-18 | [Spec](#p-118) | Draft |
| P-119 | Size Guide | `/{locale}/size-guide` | Public | F-03 | [Spec](#p-119) | Draft |
| P-120 | Terms And Conditions | `/{locale}/terms-and-conditions` | Public | F-18 | [Spec](#p-120) | Draft |
| P-121 | Wishlist | `/{locale}/wishlist` | Customer | F-07 | [Spec](#p-121) | Draft |
| P-122 | Account · Addresses | `/{locale}/account/addresses` | Customer | F-02 | [Spec](#p-122) | Draft |
| P-123 | Account · Exchanges | `/{locale}/account/exchanges` | Customer | F-12 | [Spec](#p-123) | Draft |
| P-124 | Account · Notifications | `/{locale}/account/notifications` | Customer | F-16 | [Spec](#p-124) | Draft |
| P-125 | Account · Orders · [Id] | `/{locale}/account/orders/{id}` | Customer | F-09, F-12, F-15 | [Spec](#p-125) | Draft |
| P-126 | Account · Orders | `/{locale}/account/orders` | Customer | F-09 | [Spec](#p-126) | Draft |
| P-127 | Account | `/{locale}/account` | Customer | F-02, F-09 | [Spec](#p-127) | Draft |
| P-128 | Account · Privacy · Data Requests | `/{locale}/account/privacy/data-requests` | Customer | F-02 | [Spec](#p-128) | Draft |
| P-129 | Account · Privacy | `/{locale}/account/privacy` | Customer | F-02 | [Spec](#p-129) | Draft |
| P-130 | Account · Profile | `/{locale}/account/profile` | Customer | F-02 | [Spec](#p-130) | Draft |
| P-131 | Account · Returns | `/{locale}/account/returns` | Customer | F-12 | [Spec](#p-131) | Draft |
| P-132 | Account · Reviews | `/{locale}/account/reviews` | Customer | F-15 | [Spec](#p-132) | Draft |
| P-133 | Account · Settings | `/{locale}/account/settings` | Customer | F-01, F-16, F-19 | [Spec](#p-133) | Draft |
| P-134 | Account · Support · [Id] | `/{locale}/account/support/{id}` | Customer | F-12 | [Spec](#p-134) | Draft |
| P-135 | Account · Support · New | `/{locale}/account/support/new` | Customer | F-09, F-12 | [Spec](#p-135) | Draft |
| P-136 | Account · Support | `/{locale}/account/support` | Customer | F-12 | [Spec](#p-136) | Draft |

## 3. Navigation Map

```mermaid
flowchart TD
 Home --> Catalog --> Garment --> Cart --> Checkout
 Home --> Lookbook --> Garment
 Checkout --> COD --> Receipt
 Checkout --> Gateway --> Verification --> Receipt
 Verification --> Retry --> Checkout
 Account --> Orders --> Receipt --> Returns
 StaffLogin --> Dashboard
 Dashboard --> Products --> Purchasing --> Inventory
 Dashboard --> Fulfillment --> Settlement
 Dashboard --> Reports --> Finance
 Dashboard --> Purchasing --> Inspection
 Purchasing --> Payables
 Inspection --> SupplierReturn
 Fulfillment --> RiskReview
 Settlement --> CODStatement
 Dashboard --> Support
 Account --> Tickets
 Account --> Privacy
 Cart --> Recovery
 Dashboard --> Settings --> RecoveryHistory
```

## 4. Page Spec

### P-01

**Admin · Customer Report**

- **Goal** — Compare customer activity.
- **Data shown** — Period, distinct buyers, repeat orders.
- **Components** — Date filter, chart and accessible table.
- **User actions → result** — Change dates → recalculate distinct buyers.
- **States** — Loading: reserve space for period. Empty: Show no matching records. Error: Retry the read without losing filters. Success: recalculate distinct buyers.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-050](07_api_documentation.md#api-050)

### P-02

**Admin · Expense Report**

- **Goal** — Compare operating costs by category.
- **Data shown** — Date range, category totals and posted expense history.
- **Components** — Date filters, summary values, accessible chart and source table.
- **User actions → result** — Change category filter → recalculate posted costs.
- **States** — Loading: reserve space for date range. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: recalculate posted costs.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-265](07_api_documentation.md#api-265), [API-258](07_api_documentation.md#api-258), [API-259](07_api_documentation.md#api-259), [API-254](07_api_documentation.md#api-254)

### P-03

**Admin · Product Report**

- **Goal** — Compare variant demand.
- **Data shown** — SKU, units sold, refunds and rank.
- **Components** — Date filter, chart and accessible table.
- **User actions → result** — Select a SKU → isolate its sales trend.
- **States** — Loading: reserve space for sku. Empty: Show no matching records. Error: Retry the read without losing filters. Success: isolate its sales trend.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-050](07_api_documentation.md#api-050)

### P-04

**Admin · Profit Loss Report**

- **Goal** — Compare operating profit by period.
- **Data shown** — Revenue, COGS, gross profit, expenses, fees and stock loss.
- **Components** — Date filters, summary values, accessible chart and source table.
- **User actions → result** — Choose dates → show traceable period results.
- **States** — Loading: reserve space for revenue. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: show traceable period results.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-253](07_api_documentation.md#api-253), [API-254](07_api_documentation.md#api-254)

### P-05

**Admin · Sales Report**

- **Goal** — Reconcile sales totals.
- **Data shown** — Gross receipts, refunds, net and period.
- **Components** — Date filter, chart and accessible table.
- **User actions → result** — Apply dates → redraw net receipts.
- **States** — Loading: reserve space for gross receipts. Empty: Show no matching records. Error: Retry the read without losing filters. Success: redraw net receipts.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-050](07_api_documentation.md#api-050)

### P-06

**Admin · Attributes**

- **Goal** — Define variant choices.
- **Data shown** — Dimension and allowed values.
- **Components** — Search, record list and editor.
- **User actions → result** — Add a size → offer it in the variant editor.
- **States** — Loading: reserve space for dimension and allowed values. Empty: Show available choices. Error: Keep safe input and offer retry. Success: offer it in the variant editor.
- **Form validation** — Keep choices referenced by active variants.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-087](07_api_documentation.md#api-087), [API-088](07_api_documentation.md#api-088), [API-089](07_api_documentation.md#api-089), [API-090](07_api_documentation.md#api-090)

### P-07

**Admin · Audit Logs**

- **Goal** — Trace a staff change.
- **Data shown** — Actor, action, timestamp and target.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open entry → inspect the recorded reason.
- **States** — Loading: reserve space for actor. Empty: Show no matching records. Error: Retry the read without losing filters. Success: inspect the recorded reason.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-174](07_api_documentation.md#api-174)

### P-08

**Admin · Forgot Password**

- **Goal** — Recover staff access.
- **Data shown** — Staff email.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Submit email → show generic acknowledgement.
- **States** — Loading: reserve space for staff email. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show generic acknowledgement.
- **Form validation** — Respond identically for unknown accounts.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-007](07_api_documentation.md#api-007)

### P-09

**Admin · Login**

- **Goal** — Open staff workspace.
- **Data shown** — Email and password.
- **Components** — Search, record list and editor.
- **User actions → result** — Sign in → open granted navigation.
- **States** — Loading: reserve space for email and password. Empty: Prompt for credentials. Error: Show a generic sign-in error. Success: open granted navigation.
- **Form validation** — Require an active staff grant and set staff cookies.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-203](07_api_documentation.md#api-203), [API-004](07_api_documentation.md#api-004), [API-204](07_api_documentation.md#api-204)

### P-10

**Admin · Reset Password**

- **Goal** — Replace forgotten password.
- **Data shown** — New password and confirmation.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Submit proof → return to sign-in.
- **States** — Loading: reserve space for new password and confirmation. Empty: Show available choices. Error: Keep safe input and offer retry. Success: return to sign-in.
- **Form validation** — Consume recovery proof and revoke sessions.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-008](07_api_documentation.md#api-008)

### P-11

**Admin · Banners**

- **Goal** — Schedule a homepage slide.
- **Data shown** — Preview, target, position and dates.
- **Components** — Search, record list and editor.
- **User actions → result** — Move slide → update carousel order.
- **States** — Loading: reserve space for preview. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update carousel order.
- **Form validation** — Use an internal path and valid media.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-158](07_api_documentation.md#api-158), [API-159](07_api_documentation.md#api-159), [API-160](07_api_documentation.md#api-160), [API-161](07_api_documentation.md#api-161)

### P-12

**Admin · Abandoned Carts**

- **Goal** — Review carts eligible for recovery.
- **Data shown** — Last activity, recovery status and reminder eligibility.
- **Components** — Search, record list and editor.
- **User actions → result** — Queue reminder → show pending delivery or consent restriction.
- **States** — Loading: reserve space for last activity. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: show pending delivery or consent restriction.
- **Form validation** — Recheck inactivity, verified contact, current consent, frequency cap and active cart before queueing and sending.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-219](07_api_documentation.md#api-219), [API-220](07_api_documentation.md#api-220)

### P-13

**Admin · Categories**

- **Goal** — Organize category navigation.
- **Data shown** — Parent tree, names, slug and featured flag.
- **Components** — Search, record list and editor.
- **User actions → result** — Choose parent → update breadcrumb preview.
- **States** — Loading: reserve space for parent tree. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update breadcrumb preview.
- **Form validation** — Optional parent must not form a loop.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-083](07_api_documentation.md#api-083), [API-084](07_api_documentation.md#api-084), [API-085](07_api_documentation.md#api-085), [API-086](07_api_documentation.md#api-086)

### P-14

**Admin · Collections**

- **Goal** — Curate a seasonal range.
- **Data shown** — Products, visibility window and sequence.
- **Components** — Search, record list and editor.
- **User actions → result** — Reorder garments → save display sequence.
- **States** — Loading: reserve space for products. Empty: Show available choices. Error: Keep safe input and offer retry. Success: save display sequence.
- **Form validation** — Require an ordered list of published products.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-093](07_api_documentation.md#api-093), [API-094](07_api_documentation.md#api-094), [API-095](07_api_documentation.md#api-095), [API-096](07_api_documentation.md#api-096)

### P-15

**Admin · Coupons**

- **Goal** — Limit coupon use.
- **Data shown** — Code, window, discount and remaining uses.
- **Components** — Search, record list and editor.
- **User actions → result** — Save rule → show redemption cap.
- **States** — Loading: reserve space for code. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show redemption cap.
- **Form validation** — Unique code and positive cap.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-145](07_api_documentation.md#api-145), [API-146](07_api_documentation.md#api-146), [API-147](07_api_documentation.md#api-147), [API-148](07_api_documentation.md#api-148)

### P-16

**Admin · Customer Details**

- **Goal** — Review account history.
- **Data shown** — Customer contact, account state and past orders.
- **Components** — Search, record list and editor.
- **User actions → result** — Change status → stop disabled sessions.
- **States** — Loading: reserve space for customer contact. Empty: Show available choices. Error: Keep safe input and offer retry. Success: stop disabled sessions.
- **Form validation** — Status changes revoke disabled access.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-065](07_api_documentation.md#api-065), [API-066](07_api_documentation.md#api-066)

### P-17

**Admin · Customers**

- **Goal** — Find a buyer.
- **Data shown** — Name, phone and account status.
- **Components** — Search, record list and editor.
- **User actions → result** — Select buyer → open account history.
- **States** — Loading: reserve space for name. Empty: Show available choices. Error: Keep safe input and offer retry. Success: open account history.
- **Form validation** — Status changes revoke disabled access.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-064](07_api_documentation.md#api-064), [API-065](07_api_documentation.md#api-065), [API-066](07_api_documentation.md#api-066)

### P-18

**Admin · Dashboard**

- **Goal** — Monitor current trading.
- **Data shown** — Period, recent orders, conversion, revenue and operating profit.
- **Components** — Date filter, chart and accessible table.
- **User actions → result** — Select order → inspect its timeline.
- **States** — Loading: reserve space for period. Empty: Show no matching records. Error: Retry the read without losing filters. Success: inspect its timeline.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-050](07_api_documentation.md#api-050), [API-119](07_api_documentation.md#api-119), [API-250](07_api_documentation.md#api-250)

### P-19

**Admin · Forbidden**

- **Goal** — Recover from denied access.
- **Data shown** — Access notice and return link.
- **Components** — Status panel and recovery link.
- **User actions → result** — Go back → open last allowed view.
- **States** — Loading: reserve space for access notice and return link. Empty: Show no matching records. Error: Retry the read without losing filters. Success: open last allowed view.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — Local recovery view.

### P-20

**Admin · Not Found**

- **Goal** — Recover from a stale URL.
- **Data shown** — Missing route and dashboard link.
- **Components** — Status panel and recovery link.
- **User actions → result** — Open dashboard → leave missing view.
- **States** — Loading: reserve space for missing route and dashboard link. Empty: Show no matching records. Error: Retry the read without losing filters. Success: leave missing view.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — Local recovery view.

### P-21

**Admin · Server Error**

- **Goal** — Recover after an outage.
- **Data shown** — Request reference and retry control.
- **Components** — Status panel and recovery link.
- **User actions → result** — Retry read → reload without resubmitting a write.
- **States** — Loading: reserve space for request reference and retry control. Empty: Show no matching records. Error: Retry the read without losing filters. Success: reload without resubmitting a write.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — Local recovery view.

### P-22

**Admin · Exchange Details**

- **Goal** — Allocate a replacement.
- **Data shown** — Original SKU, desired size, inspection and hold.
- **Components** — Search, record list and editor.
- **User actions → result** — Reserve variant → show held replacement.
- **States** — Loading: reserve space for original sku. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show held replacement.
- **Form validation** — Allowed actions by state and specific grant: approve, reject, reserve, dispatch, complete. Require sellable count on inspection and verified external proof before financial success.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-138](07_api_documentation.md#api-138), [API-185](07_api_documentation.md#api-185)

### P-23

**Admin · Exchanges**

- **Goal** — Review exchange queue.
- **Data shown** — Request, original line and current stage.
- **Components** — Search, record list and editor.
- **User actions → result** — Open request → inspect eligibility.
- **States** — Loading: reserve space for request. Empty: Show available choices. Error: Keep safe input and offer retry. Success: inspect eligibility.
- **Form validation** — Allowed actions by state and specific grant: approve, reject, reserve, dispatch, complete. Require sellable count on inspection and verified external proof before financial success.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-137](07_api_documentation.md#api-137), [API-138](07_api_documentation.md#api-138), [API-185](07_api_documentation.md#api-185)

### P-24

**Admin · Expense Categories**

- **Goal** — Maintain expense classifications.
- **Data shown** — Category name and active state.
- **Components** — Search, record list and editor.
- **User actions → result** — Archive category → hide from future drafts.
- **States** — Loading: reserve space for category name and active state. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: hide from future drafts.
- **Form validation** — Unique normalized category name. Archive referenced categories without deleting history.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-255](07_api_documentation.md#api-255), [API-256](07_api_documentation.md#api-256), [API-257](07_api_documentation.md#api-257)

### P-25

**Admin · Expenses**

- **Goal** — Record and review operating expenses.
- **Data shown** — Category, amount, incurred date, reference and posting state.
- **Components** — Search, record list and editor.
- **User actions → result** — Post draft → include it in operating profit once.
- **States** — Loading: reserve space for category. Empty: Show no matching records and keep filters. Error: Preserve draft or show already-posted state. Success: include it in operating profit once.
- **Form validation** — Positive amount, active category; exclude inventory purchases, supplier settlement and already recorded carrier fees; reversesId is optional and must identify a reversed expense if supplied. Only a draft may be edited. Post a draft once; reverse a posted expense with documented reason. Record a corrected expense as a new draft linked to the original, without rewriting original posting; a reversal posts an opposite event and a replacement draft may refer to original by reversesId.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-258](07_api_documentation.md#api-258), [API-259](07_api_documentation.md#api-259), [API-260](07_api_documentation.md#api-260), [API-261](07_api_documentation.md#api-261), [API-262](07_api_documentation.md#api-262)

### P-26

**Admin · COGS Report**

- **Goal** — Compare original cost of delivered goods.
- **Data shown** — SKU, delivered quantity, returned units and net cost.
- **Components** — Date filters, summary values, accessible chart and source table.
- **User actions → result** — Select period → see COGS with cost recoveries.
- **States** — Loading: reserve space for sku. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: see COGS with cost recoveries.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-251](07_api_documentation.md#api-251), [API-254](07_api_documentation.md#api-254)

### P-27

**Admin · Finance Overview**

- **Goal** — Review current business performance.
- **Data shown** — Gross and net revenue, COGS, profit, costs and inventory valuation.
- **Components** — Date filters, summary values, accessible chart and source table.
- **User actions → result** — Open valuation → see costs by stock condition.
- **States** — Loading: reserve space for gross and net revenue. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: see costs by stock condition.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-250](07_api_documentation.md#api-250), [API-251](07_api_documentation.md#api-251), [API-252](07_api_documentation.md#api-252), [API-253](07_api_documentation.md#api-253)

### P-28

**Admin · Profit Loss**

- **Goal** — Inspect operational profit and loss.
- **Data shown** — Date range, income, cost, expenses, fees and losses.
- **Components** — Date filters, summary values, accessible chart and source table.
- **User actions → result** — Open a source event → see its financial posting.
- **States** — Loading: reserve space for date range. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: see its financial posting.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-253](07_api_documentation.md#api-253), [API-254](07_api_documentation.md#api-254)

### P-29

**Admin · Risk Reviews**

- **Goal** — Review suspicious orders before dispatch.
- **Data shown** — Order number, matched rule versions, status and decision reason.
- **Components** — Search, record list and editor.
- **User actions → result** — Approve review → restore eligibility for packing.
- **States** — Loading: reserve space for order number. Empty: Show no matching records and keep filters. Error: Keep order on hold and show review conflict. Success: restore eligibility for packing.
- **Form validation** — Lock order and review. Reject before dispatch only, triggering cancellation and paid refund review; approve clears risk hold without bypassing payment or stock checks.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-225](07_api_documentation.md#api-225), [API-226](07_api_documentation.md#api-226), [API-227](07_api_documentation.md#api-227)

### P-30

**Admin · Risk Rules**

- **Goal** — Maintain deterministic order risk rules.
- **Data shown** — Rule name, version, conditions and activation state.
- **Components** — Search, record list and editor.
- **User actions → result** — Activate version → apply it to new assessments.
- **States** — Loading: reserve space for rule name. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: apply it to new assessments.
- **Form validation** — Whitelist deterministic operational signals and bounded thresholds. A change creates a new version; do not use protected characteristics. Record activation in audit. Existing order assessment evidence remains immutable.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-222](07_api_documentation.md#api-222), [API-223](07_api_documentation.md#api-223), [API-224](07_api_documentation.md#api-224)

### P-31

**Admin · Damaged Stock**

- **Goal** — Manage defective units and disposal.
- **Data shown** — Receipt lot, SKU, condition, quantity and cost.
- **Components** — Search, record list and editor.
- **User actions → result** — Dispose units → reduce damaged count and record loss.
- **States** — Loading: reserve space for receipt lot. Empty: Show no matching records and keep filters. Error: Show remaining damaged quantity without posting loss. Success: reduce damaged count and record loss.
- **Form validation** — Action damage moves unreserved sellable units to damaged; dispose removes damaged units and posts irrecoverable cost once. Require supervisor grant.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-217](07_api_documentation.md#api-217), [API-218](07_api_documentation.md#api-218)

### P-32

**Admin · Inventory**

- **Goal** — Control available stock.
- **Data shown** — SKU, warehouse, sellable, reserved, quarantine, damaged and available.
- **Components** — Site filter, SKU table and movement form.
- **User actions → result** — Transfer units → update both balances.
- **States** — Loading: reserve space for sku. Empty: No balance for this SKU. Error: Show available units before retrying a transfer. Success: update both balances.
- **Form validation** — Require a nonzero signed delta and preserve reserved units; identify receipt provenance and document cost basis for corrections; upward correction requires historical receipt lot and verified reason. Distinct stock rows for the same SKU with enough free units; preserve receipt-lot cost and condition. Only threshold may change here. Balances change through movements.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-110](07_api_documentation.md#api-110), [API-021](07_api_documentation.md#api-021), [API-022](07_api_documentation.md#api-022), [API-112](07_api_documentation.md#api-112), [API-217](07_api_documentation.md#api-217)

### P-33

**Admin · Stock Movements**

- **Goal** — Trace quantity changes.
- **Data shown** — SKU, location, delta, reason and operator.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Select movement → inspect its source.
- **States** — Loading: reserve space for sku. Empty: Show no matching records. Error: Retry the read without losing filters. Success: inspect its source.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-117](07_api_documentation.md#api-117)

### P-34

**Admin · Warehouses**

- **Goal** — Maintain stock sites.
- **Data shown** — Site code, name and availability.
- **Components** — Search, record list and editor.
- **User actions → result** — Deactivate empty site → remove it from transfers.
- **States** — Loading: reserve space for site code. Empty: Show available choices. Error: Keep safe input and offer retry. Success: remove it from transfers.
- **Form validation** — Prevent closing a site with stock.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-113](07_api_documentation.md#api-113), [API-114](07_api_documentation.md#api-114), [API-115](07_api_documentation.md#api-115), [API-116](07_api_documentation.md#api-116)

### P-35

**Admin · Locations**

- **Goal** — Maintain delivery hierarchy.
- **Data shown** — Division, district and service area.
- **Components** — Search, record list and editor.
- **User actions → result** — Choose district → restrict available children.
- **States** — Loading: reserve space for division. Empty: Show available choices. Error: Keep safe input and offer retry. Success: restrict available children.
- **Form validation** — Omit parentId for divisions and reject cycles.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-068](07_api_documentation.md#api-068), [API-069](07_api_documentation.md#api-069), [API-070](07_api_documentation.md#api-070), [API-071](07_api_documentation.md#api-071)

### P-36

**Admin · Lookbooks**

- **Goal** — Publish outfit stories.
- **Data shown** — Localized title, image order and garment links.
- **Components** — Search, record list and editor.
- **User actions → result** — Select image → attach a published product.
- **States** — Loading: reserve space for localized title. Empty: Show available choices. Error: Keep safe input and offer retry. Success: attach a published product.
- **Form validation** — Publish only approved images and visible links.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-164](07_api_documentation.md#api-164), [API-165](07_api_documentation.md#api-165), [API-166](07_api_documentation.md#api-166), [API-167](07_api_documentation.md#api-167)

### P-37

**Admin · Media Library**

- **Goal** — Prepare garment imagery.
- **Data shown** — Image preview, size and alternate text.
- **Components** — Search, record list and editor.
- **User actions → result** — Upload valid image → display optimized preview.
- **States** — Loading: reserve space for image preview. Empty: Show available choices. Error: Keep safe input and offer retry. Success: display optimized preview.
- **Form validation** — Decode and verify image. Example data is abbreviated.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-168](07_api_documentation.md#api-168), [API-170](07_api_documentation.md#api-170)

### P-38

**Admin · Notifications**

- **Goal** — Review operational alerts.
- **Data shown** — Subject, time and read state.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open alert → display message detail.
- **States** — Loading: reserve space for subject. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display message detail.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-198](07_api_documentation.md#api-198)

### P-39

**Admin · Order Details**

- **Goal** — Prepare fulfillment.
- **Data shown** — Receipt, payment state, risk clearance and timeline.
- **Components** — Search, record list and editor.
- **User actions → result** — Mark packed → enable shipment booking.
- **States** — Loading: reserve space for receipt. Empty: Show available choices. Error: Keep safe input and offer retry. Success: enable shipment booking.
- **Form validation** — Allowed actions by state and specific grant: confirm, pack, cancel. Require sellable count on inspection and verified external proof before financial success; packing requires clear risk status. Require a packed order and an eligible carrier. Verify buyer proof through the registered order contact and audit the review. Apply normal return eligibility.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-120](07_api_documentation.md#api-120), [API-181](07_api_documentation.md#api-181), [API-134](07_api_documentation.md#api-134), [API-202](07_api_documentation.md#api-202), [API-225](07_api_documentation.md#api-225)

### P-40

**Admin · Order Invoice**

- **Goal** — Print a purchase receipt.
- **Data shown** — Locked line prices, discounts, fees and total.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Print → render the frozen invoice.
- **States** — Loading: reserve space for locked line prices. Empty: Show no matching records. Error: Retry the read without losing filters. Success: render the frozen invoice.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-195](07_api_documentation.md#api-195)

### P-41

**Admin · Orders**

- **Goal** — Find orders to fulfill.
- **Data shown** — Number, payment, delivery state and total.
- **Components** — Search, record list and editor.
- **User actions → result** — Filter by status → show matching orders.
- **States** — Loading: reserve space for number. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show matching orders.
- **Form validation** — Allowed actions by state and specific grant: confirm, pack, cancel. Require sellable count on inspection and verified external proof before financial success; packing requires clear risk status.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-119](07_api_documentation.md#api-119), [API-120](07_api_documentation.md#api-120), [API-181](07_api_documentation.md#api-181), [API-195](07_api_documentation.md#api-195)

### P-42

**Admin · COD Reconciliation**

- **Goal** — Match courier collections.
- **Data shown** — Courier statement, gross, fees, net, tracking and match state.
- **Components** — Search, record list and editor.
- **User actions → result** — Match statement → reconcile eligible COD collections.
- **States** — Loading: reserve space for courier statement. Empty: No outstanding payouts. Error: Flag the mismatched net amount. Success: reconcile eligible COD collections.
- **Form validation** — Match carrier, delivered tracking, collected COD and amount. A payment can match one active statement line. Leave disputes unresolved and retry only unmatched lines; a mismatched collection remains unmatched. A reconciliation fee posts only on successfully matched line.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-121](07_api_documentation.md#api-121), [API-228](07_api_documentation.md#api-228), [API-229](07_api_documentation.md#api-229), [API-231](07_api_documentation.md#api-231)

### P-43

**Admin · COD Settlement**

- **Goal** — Reconcile courier COD statements.
- **Data shown** — Courier, statement reference, tracking, gross, fee, net and match state.
- **Components** — Search, record list and editor.
- **User actions → result** — Reconcile → show matched and unresolved lines.
- **States** — Loading: reserve space for courier. Empty: Show no matching records and keep filters. Error: Show mismatched tracking or amount without marking reconciled. Success: show matched and unresolved lines.
- **Form validation** — Require statement and line arithmetic; unique carrier reference and tracking within batch. Match carrier, delivered tracking, collected COD and amount. A payment can match one active statement line. Leave disputes unresolved and retry only unmatched lines; a mismatched collection remains unmatched. A reconciliation fee posts only on successfully matched line.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-228](07_api_documentation.md#api-228), [API-229](07_api_documentation.md#api-229), [API-230](07_api_documentation.md#api-230), [API-231](07_api_documentation.md#api-231)

### P-44

**Admin · Payment Details**

- **Goal** — Investigate a transaction.
- **Data shown** — Provider, reference, amount and verification result.
- **Components** — Search, record list and editor.
- **User actions → result** — Verify receipt → show match or flag discrepancy.
- **States** — Loading: reserve space for provider. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show match or flag discrepancy.
- **Form validation** — Allowed actions by state and specific grant: verify, flag, resolve. Require sellable count on inspection and verified external proof before financial success.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-122](07_api_documentation.md#api-122), [API-182](07_api_documentation.md#api-182)

### P-45

**Admin · Payments**

- **Goal** — Find outstanding collections.
- **Data shown** — Provider, status, amount and reference.
- **Components** — Search, record list and editor.
- **User actions → result** — Select transaction → open verification detail.
- **States** — Loading: reserve space for provider. Empty: Show available choices. Error: Keep safe input and offer retry. Success: open verification detail.
- **Form validation** — For online payments only. Verify amount and fee; use the COD statement workflow for courier collections. Allowed actions by state and specific grant: verify, flag, resolve. Require sellable count on inspection and verified external proof before financial success.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-040](07_api_documentation.md#api-040), [API-121](07_api_documentation.md#api-121), [API-122](07_api_documentation.md#api-122), [API-182](07_api_documentation.md#api-182)

### P-46

**Admin · Permissions**

- **Goal** — Clarify grant meanings.
- **Data shown** — Permission code and description.
- **Components** — Search, record list and editor.
- **User actions → result** — Edit description → keep permission code unchanged.
- **States** — Loading: reserve space for permission code and description. Empty: Show available choices. Error: Keep safe input and offer retry. Success: keep permission code unchanged.
- **Form validation** — Permission code is immutable.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-061](07_api_documentation.md#api-061), [API-062](07_api_documentation.md#api-062), [API-063](07_api_documentation.md#api-063)

### P-47

**Admin · Pricing**

- **Goal** — Schedule variant prices.
- **Data shown** — SKU, regular price, sale price and active dates.
- **Components** — SKU table, date picker and bulk edit dialog.
- **User actions → result** — Apply price → show changed SKUs and effective amounts.
- **States** — Loading: reserve space for sku. Empty: Choose an unpriced variant. Error: Highlight invalid dates or excessive sale price. Success: show changed SKUs and effective amounts.
- **Form validation** — Optional sale below regular within a valid interval. 1–100 distinct IDs. Reject the entire set on validation failure.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-141](07_api_documentation.md#api-141), [API-143](07_api_documentation.md#api-143), [API-144](07_api_documentation.md#api-144), [API-194](07_api_documentation.md#api-194)

### P-48

**Admin · Consent Records**

- **Goal** — Review recorded consent evidence.
- **Data shown** — Purpose, policy version, decision and customer reference.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Filter by purpose → inspect historical decisions.
- **States** — Loading: reserve space for purpose. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: inspect historical decisions.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-245](07_api_documentation.md#api-245)

### P-49

**Admin · Privacy Requests**

- **Goal** — Process verified data requests.
- **Data shown** — Request kind, verification state, reviewer and outcome.
- **Components** — Search, record list and editor.
- **User actions → result** — Approve → queue export or anonymization under approved policy.
- **States** — Loading: reserve space for request kind. Empty: Show no matching records and keep filters. Error: Keep request open and show verification requirement. Success: queue export or anonymization under approved policy.
- **Form validation** — Approve or reject with reason after identity verification. Worker exports or anonymizes eligible data. Preserve financial history and hold records under approved policy; retain only approved necessary history; artifact never public and download requires recent owner authentication.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-246](07_api_documentation.md#api-246), [API-247](07_api_documentation.md#api-247), [API-248](07_api_documentation.md#api-248)

### P-50

**Admin · Create Product**

- **Goal** — Create a garment draft.
- **Data shown** — Names, category, fit, care, images and size guide.
- **Components** — Search, record list and editor.
- **User actions → result** — Save draft → open unpublished product.
- **States** — Loading: reserve space for names. Empty: Show available choices. Error: Keep safe input and offer retry. Success: open unpublished product.
- **Form validation** — Publish only with an image and priced active SKU. Decode and verify image. Example data is abbreviated.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-075](07_api_documentation.md#api-075), [API-170](07_api_documentation.md#api-170)

### P-51

**Admin · Edit Product**

- **Goal** — Update garment details.
- **Data shown** — Existing descriptions, images and visibility.
- **Components** — Search, record list and editor.
- **User actions → result** — Publish → show public link after validation.
- **States** — Loading: reserve space for existing descriptions. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show public link after validation.
- **Form validation** — Publish only with an image and priced active SKU.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-074](07_api_documentation.md#api-074), [API-076](07_api_documentation.md#api-076)

### P-52

**Admin · Product Details**

- **Goal** — Review product readiness.
- **Data shown** — Visibility, gallery, variants and prices.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Select variant → inspect SKU options.
- **States** — Loading: reserve space for visibility. Empty: Show no matching records. Error: Retry the read without losing filters. Success: inspect SKU options.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-074](07_api_documentation.md#api-074), [API-077](07_api_documentation.md#api-077)

### P-53

**Admin · Products**

- **Goal** — Manage the catalog.
- **Data shown** — Products, availability and featured state.
- **Components** — Search, record list and editor.
- **User actions → result** — Bulk feature → update selected cards.
- **States** — Loading: reserve space for products. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update selected cards.
- **Form validation** — 1–100 distinct IDs. Reject the entire set on validation failure.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-073](07_api_documentation.md#api-073), [API-193](07_api_documentation.md#api-193)

### P-54

**Admin · Profile**

- **Goal** — Secure staff access.
- **Data shown** — Sessions and current password form.
- **Components** — Search, record list and editor.
- **User actions → result** — Change password → require authentication again.
- **States** — Loading: reserve space for sessions and current password form. Empty: Show available choices. Error: Keep safe input and offer retry. Success: require authentication again.
- **Form validation** — Verify current password before revoking previous sessions. Clear cookies and invalidate refresh proof.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-204](07_api_documentation.md#api-204), [API-010](07_api_documentation.md#api-010), [API-009](07_api_documentation.md#api-009), [API-006](07_api_documentation.md#api-006)

### P-55

**Admin · Promotions**

- **Goal** — Schedule a discount.
- **Data shown** — Rules, eligibility and campaign dates.
- **Components** — Search, record list and editor.
- **User actions → result** — Save campaign → show active window.
- **States** — Loading: reserve space for rules. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show active window.
- **Form validation** — Validate interval and discount bounds.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-149](07_api_documentation.md#api-149), [API-150](07_api_documentation.md#api-150), [API-151](07_api_documentation.md#api-151), [API-152](07_api_documentation.md#api-152)

### P-56

**Admin · Purchase Return Details**

- **Goal** — Review or complete a supplier return.
- **Data shown** — Original receipt lot, condition, quantity, credit and status.
- **Components** — Search, record list and editor.
- **User actions → result** — Complete approved handover → remove stock and post one credit.
- **States** — Loading: reserve space for original receipt lot. Empty: Show no matching records and keep filters. Error: Show unavailable lot units or unverified handover. Success: remove stock and post one credit.
- **Form validation** — Use approve, reject, complete or cancel only in valid state. On complete verify actual handover, remove eligible lot units, post credit once. Preserve reserved sellable stock; approval locks and claims free lot units; cancellation releases the claim; completion verifies claim and decrements quantities.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-210](07_api_documentation.md#api-210), [API-212](07_api_documentation.md#api-212)

### P-57

**Admin · Purchase Returns**

- **Goal** — Start and track returns to suppliers.
- **Data shown** — Supplier, lot, condition, quantity and return reference.
- **Components** — Search, record list and editor.
- **User actions → result** — Submit request → add it to the review queue.
- **States** — Loading: reserve space for supplier. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: add it to the review queue.
- **Form validation** — Lot originates from this supplier. Quantity is uncommitted and credit derives from original receipt cost.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-209](07_api_documentation.md#api-209), [API-211](07_api_documentation.md#api-211)

### P-58

**Admin · Create Purchase**

- **Goal** — Order supplier stock.
- **Data shown** — Supplier, SKU lines, quantities and unit costs.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Save purchase → assign purchase reference.
- **States** — Loading: reserve space for supplier. Empty: Show available choices. Error: Keep safe input and offer retry. Success: assign purchase reference.
- **Form validation** — Only edit draft lines and require positive counts.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-108](07_api_documentation.md#api-108)

### P-59

**Admin · Purchase Details**

- **Goal** — Receive goods into quarantine.
- **Data shown** — Expected, counted, quarantined and outstanding quantities.
- **Components** — Search, record list and editor.
- **User actions → result** — Post receipt → update quarantine and supplier obligation.
- **States** — Loading: reserve space for expected. Empty: No outstanding units. Error: Show remaining units before resubmission. Success: update quarantine and supplier obligation.
- **Form validation** — Line belongs to this purchase and count fits outstanding units; place units in quarantine and post receipt liability exactly once using frozen purchase unit cost.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-107](07_api_documentation.md#api-107), [API-023](07_api_documentation.md#api-023), [API-213](07_api_documentation.md#api-213), [API-205](07_api_documentation.md#api-205)

### P-60

**Admin · Purchases**

- **Goal** — Track procurement.
- **Data shown** — Supplier, reference and purchase status.
- **Components** — Search, record list and editor.
- **User actions → result** — Select purchase → open receipt history.
- **States** — Loading: reserve space for supplier. Empty: Show available choices. Error: Keep safe input and offer retry. Success: open receipt history.
- **Form validation** — Line belongs to this purchase and count fits outstanding units; place units in quarantine and post receipt liability exactly once using frozen purchase unit cost. Only edit draft lines and require positive counts.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-023](07_api_documentation.md#api-023), [API-106](07_api_documentation.md#api-106), [API-107](07_api_documentation.md#api-107), [API-108](07_api_documentation.md#api-108), [API-109](07_api_documentation.md#api-109)

### P-61

**Admin · Inspection Details**

- **Goal** — Record inspection outcome.
- **Data shown** — Claimed quantity, accepted and rejected counts, reason and inspector.
- **Components** — Search, record list and editor.
- **User actions → result** — Complete → release accepted stock and classify damaged units.
- **States** — Loading: reserve space for claimed quantity. Empty: Show no matching records and keep filters. Error: Show remaining quarantine and count mismatch. Success: release accepted stock and classify damaged units.
- **Form validation** — Accepted and rejected counts must total the claimed quantity. Update lot and sellable balance atomically. Record damage source without posting a second loss. Pending inspection only; release its quarantine claim without moving units.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-214](07_api_documentation.md#api-214), [API-216](07_api_documentation.md#api-216), [API-263](07_api_documentation.md#api-263)

### P-62

**Admin · Quality Control**

- **Goal** — Schedule receipt inspections.
- **Data shown** — Receipt lot, outstanding quarantine and inspection state.
- **Components** — Search, record list and editor.
- **User actions → result** — Start inspection → claim uninspected units.
- **States** — Loading: reserve space for receipt lot. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: claim uninspected units.
- **Form validation** — Quantity must be uninspected quarantine and locked against concurrent inspection claims; subtract active inspection and approved supplier-return claims from quarantine.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-213](07_api_documentation.md#api-213), [API-215](07_api_documentation.md#api-215)

### P-63

**Admin · Refunds**

- **Goal** — Verify repayments.
- **Data shown** — Payment, requested amount and remaining balance.
- **Components** — Search, record list and editor.
- **User actions → result** — Approve request → enable processing once.
- **States** — Loading: reserve space for payment. Empty: No pending repayments. Error: Recheck gateway status before retry. Success: enable processing once.
- **Form validation** — Allowed actions by state and specific grant: approve, reject, process, verify. Require sellable count on inspection and verified external proof before financial success; verify component amounts against captured line totals and post refund impact once. Require a paid cancellation with refundable balance.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-139](07_api_documentation.md#api-139), [API-186](07_api_documentation.md#api-186), [API-201](07_api_documentation.md#api-201)

### P-64

**Admin · Return Details**

- **Goal** — Inspect returned goods.
- **Data shown** — Return reason, delivered count and sellable count.
- **Components** — Search, record list and editor.
- **User actions → result** — Confirm inspection → restore accepted units.
- **States** — Loading: reserve space for return reason. Empty: Show available choices. Error: Keep safe input and offer retry. Success: restore accepted units.
- **Form validation** — Allowed actions by state and specific grant: approve, reject, receive, inspect. Require sellable count on inspection and verified external proof before financial success; record restored units against original cost issue and inspect condition before sellable restoration.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-136](07_api_documentation.md#api-136), [API-184](07_api_documentation.md#api-184)

### P-65

**Admin · Returns**

- **Goal** — Review return requests.
- **Data shown** — Request, order line, quantity and state.
- **Components** — Search, record list and editor.
- **User actions → result** — Choose request → open inspection history.
- **States** — Loading: reserve space for request. Empty: No open requests. Error: Retry the return queue. Success: open inspection history.
- **Form validation** — Allowed actions by state and specific grant: approve, reject, receive, inspect. Require sellable count on inspection and verified external proof before financial success; record restored units against original cost issue and inspect condition before sellable restoration. Verify buyer proof through the registered order contact and audit the review. Apply normal return eligibility.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-135](07_api_documentation.md#api-135), [API-136](07_api_documentation.md#api-136), [API-184](07_api_documentation.md#api-184), [API-202](07_api_documentation.md#api-202)

### P-66

**Admin · Reviews**

- **Goal** — Moderate buyer feedback.
- **Data shown** — Stars, comment and publication status.
- **Components** — Search, record list and editor.
- **User actions → result** — Approve review → refresh public average.
- **States** — Loading: reserve space for stars. Empty: Show available choices. Error: Keep safe input and offer retry. Success: refresh public average.
- **Form validation** — Allowed actions by state and specific grant: approve, reject. Require sellable count on inspection and verified external proof before financial success.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-172](07_api_documentation.md#api-172), [API-187](07_api_documentation.md#api-187)

### P-67

**Admin · Roles**

- **Goal** — Configure staff roles.
- **Data shown** — Role name and permitted actions.
- **Components** — Search, record list and editor.
- **User actions → result** — Save grants → update effective access.
- **States** — Loading: reserve space for role name and permitted actions. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update effective access.
- **Form validation** — Grant only delegable permissions.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-057](07_api_documentation.md#api-057), [API-058](07_api_documentation.md#api-058), [API-059](07_api_documentation.md#api-059), [API-060](07_api_documentation.md#api-060)

### P-68

**Admin · Backup Recovery**

- **Goal** — Review backup integrity and recovery drills.
- **Data shown** — Run reference, type, completion, verification result and recovery elapsed time.
- **Components** — Read-only run history and verification detail.
- **User actions → result** — Refresh history → see latest verified drill without exposing restore commands.
- **States** — Loading: reserve space for run reference. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: see latest verified drill without exposing restore commands.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-249](07_api_documentation.md#api-249)

### P-69

**Admin · General Settings**

- **Goal** — Maintain public store details.
- **Data shown** — Store identity, support contact and policy text.
- **Components** — Search, record list and editor.
- **User actions → result** — Save changes → refresh public content.
- **States** — Loading: reserve space for store identity. Empty: Show available choices. Error: Keep safe input and offer retry. Success: refresh public content.
- **Form validation** — Never publish private keys or secrets.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-177](07_api_documentation.md#api-177), [API-180](07_api_documentation.md#api-180)

### P-70

**Admin · Notification Settings**

- **Goal** — Set notification defaults.
- **Data shown** — Event types and enabled channels.
- **Components** — Search, record list and editor.
- **User actions → result** — Change channel → update future notices.
- **States** — Loading: reserve space for event types and enabled channels. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update future notices.
- **Form validation** — Never publish private keys or secrets.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-177](07_api_documentation.md#api-177), [API-180](07_api_documentation.md#api-180)

### P-71

**Admin · Payment Settings**

- **Goal** — Control checkout methods.
- **Data shown** — Provider availability and mode.
- **Components** — Search, record list and editor.
- **User actions → result** — Enable configured option → expose eligible method.
- **States** — Loading: reserve space for provider availability and mode. Empty: Show available choices. Error: Keep safe input and offer retry. Success: expose eligible method.
- **Form validation** — Never publish private keys or secrets.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-177](07_api_documentation.md#api-177), [API-180](07_api_documentation.md#api-180)

### P-72

**Admin · Shipping Settings**

- **Goal** — Set delivery defaults.
- **Data shown** — Active carrier and routing preference.
- **Components** — Search, record list and editor.
- **User actions → result** — Save default → apply to new quotes.
- **States** — Loading: reserve space for active carrier and routing preference. Empty: Show available choices. Error: Keep safe input and offer retry. Success: apply to new quotes.
- **Form validation** — Never publish private keys or secrets.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-177](07_api_documentation.md#api-177), [API-180](07_api_documentation.md#api-180)

### P-73

**Admin · Return To Origin**

- **Goal** — Track parcels returning to origin.
- **Data shown** — Carrier, tracking and inspection state.
- **Components** — Search, record list and editor.
- **User actions → result** — Confirm receipt → queue condition check.
- **States** — Loading: reserve space for carrier. Empty: Show available choices. Error: Keep safe input and offer retry. Success: queue condition check.
- **Form validation** — Allowed actions by state and specific grant: dispatch, retry, rto, inspect. Require sellable count on inspection and verified external proof before financial success; handover requires risk clearance and captures FIFO lot cost; delivered status triggers one revenue and COGS posting; record restored units against original cost issue and inspect condition before sellable restoration; allowed actions dispatch, retry, rto, inspect, lost; lost requires verified loss and closes only the affected parcel.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-132](07_api_documentation.md#api-132), [API-183](07_api_documentation.md#api-183)

### P-74

**Admin · Shipments**

- **Goal** — Monitor dispatch.
- **Data shown** — Order, courier, tracking and progress.
- **Components** — Search, record list and editor.
- **User actions → result** — Sync carrier → append newer status only.
- **States** — Loading: reserve space for order. Empty: Show available choices. Error: Keep safe input and offer retry. Success: append newer status only.
- **Form validation** — Allowed actions by state and specific grant: dispatch, retry, rto, inspect. Require sellable count on inspection and verified external proof before financial success; handover requires risk clearance and captures FIFO lot cost; delivered status triggers one revenue and COGS posting; record restored units against original cost issue and inspect condition before sellable restoration; allowed actions dispatch, retry, rto, inspect, lost; lost requires verified loss and closes only the affected parcel. Use stored carrier reference and ignore stale events; on verified delivery post operational amounts, at COD collection verify collection separately.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-132](07_api_documentation.md#api-132), [API-183](07_api_documentation.md#api-183), [API-197](07_api_documentation.md#api-197)

### P-75

**Admin · Shipping Methods**

- **Goal** — Price a delivery method.
- **Data shown** — Zone, carrier, fee and availability.
- **Components** — Search, record list and editor.
- **User actions → result** — Save rate → use it for new quotes.
- **States** — Loading: reserve space for zone. Empty: Show available choices. Error: Keep safe input and offer retry. Success: use it for new quotes.
- **Form validation** — Expose only eligible methods for the selected location.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-124](07_api_documentation.md#api-124), [API-125](07_api_documentation.md#api-125), [API-126](07_api_documentation.md#api-126), [API-127](07_api_documentation.md#api-127)

### P-76

**Admin · Shipping Zones**

- **Goal** — Define service coverage.
- **Data shown** — Zone name and included areas.
- **Components** — Search, record list and editor.
- **User actions → result** — Assign area → update coverage map.
- **States** — Loading: reserve space for zone name and included areas. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update coverage map.
- **Form validation** — Use each service area once.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-128](07_api_documentation.md#api-128), [API-130](07_api_documentation.md#api-130), [API-131](07_api_documentation.md#api-131)

### P-77

**Admin · Size Guides**

- **Goal** — Maintain measurement charts.
- **Data shown** — Garment size, unit and measurement grid.
- **Components** — Search, record list and editor.
- **User actions → result** — Save chart → update linked product guide.
- **States** — Loading: reserve space for garment size. Empty: Show available choices. Error: Keep safe input and offer retry. Success: update linked product guide.
- **Form validation** — Use positive measurements and one unit per chart.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-098](07_api_documentation.md#api-098), [API-099](07_api_documentation.md#api-099), [API-100](07_api_documentation.md#api-100), [API-101](07_api_documentation.md#api-101)

### P-78

**Admin · Supplier Payables**

- **Goal** — Review supplier liabilities and record payments.
- **Data shown** — Supplier, receipt obligations, invoice references, credits and balance.
- **Components** — Search, record list and editor.
- **User actions → result** — Record verified payment → reduce the outstanding balance.
- **States** — Loading: reserve space for supplier. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: reduce the outstanding balance.
- **Form validation** — Match invoice supplier, unique reference and receipt obligations. Invoice association never posts a second liability. Verify external payment evidence, unique supplier reference and allocated amounts. Do not execute a bank transfer from this API.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-205](07_api_documentation.md#api-205), [API-206](07_api_documentation.md#api-206), [API-207](07_api_documentation.md#api-207), [API-208](07_api_documentation.md#api-208), [API-264](07_api_documentation.md#api-264)

### P-79

**Admin · Supplier Payment History**

- **Goal** — Review recorded supplier payments.
- **Data shown** — Supplier, payment reference, date, amount and allocations.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Filter supplier → list verified outbound payments.
- **States** — Loading: reserve space for supplier. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: list verified outbound payments.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-206](07_api_documentation.md#api-206)

### P-80

**Admin · Suppliers**

- **Goal** — Maintain supplier contacts.
- **Data shown** — Name, contact and active flag.
- **Components** — Search, record list and editor.
- **User actions → result** — Deactivate → hide from new purchases.
- **States** — Loading: reserve space for name. Empty: Show available choices. Error: Keep safe input and offer retry. Success: hide from new purchases.
- **Form validation** — Preserve purchase history on deactivation.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-102](07_api_documentation.md#api-102), [API-103](07_api_documentation.md#api-103), [API-104](07_api_documentation.md#api-104), [API-105](07_api_documentation.md#api-105)

### P-81

**Admin · Support Tickets**

- **Goal** — Triage assigned customer tickets.
- **Data shown** — Subject, order reference, assignee and status.
- **Components** — Search, record list and editor.
- **User actions → result** — Assign ticket → show it in operator queue.
- **States** — Loading: reserve space for subject. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: show it in operator queue.
- **Form validation** — Assignee must hold support grant. Enforce open, in_progress, resolved, closed transitions and separate assignment or status action grants.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-236](07_api_documentation.md#api-236), [API-239](07_api_documentation.md#api-239)

### P-82

**Admin · Ticket Details**

- **Goal** — Resolve the customer conversation.
- **Data shown** — Ordered messages, ownership, assignee and status.
- **Components** — Search, record list and editor.
- **User actions → result** — Reply → append message and notify customer.
- **States** — Loading: reserve space for ordered messages. Empty: Show no matching records and keep filters. Error: Show validation or reconciliation issue and retain safe input. Success: append message and notify customer.
- **Form validation** — Require ticket access, sanitize plain text, enqueue notice. Assignee must hold support grant. Enforce open, in_progress, resolved, closed transitions and separate assignment or status action grants.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-237](07_api_documentation.md#api-237), [API-238](07_api_documentation.md#api-238), [API-239](07_api_documentation.md#api-239)

### P-83

**Admin · Taxes**

- **Goal** — Configure tax rates.
- **Data shown** — Name, basis points and active flag.
- **Components** — Search, record list and editor.
- **User actions → result** — Save rate → apply on new quotes.
- **States** — Loading: reserve space for name. Empty: Show available choices. Error: Keep safe input and offer retry. Success: apply on new quotes.
- **Form validation** — Rate between zero and 10000 basis points.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-153](07_api_documentation.md#api-153), [API-154](07_api_documentation.md#api-154), [API-155](07_api_documentation.md#api-155), [API-156](07_api_documentation.md#api-156)

### P-84

**Admin · Users**

- **Goal** — Provision staff.
- **Data shown** — Email, account state and assigned roles.
- **Components** — Search, record list and editor.
- **User actions → result** — Suspend account → terminate active access.
- **States** — Loading: reserve space for email. Empty: Show available choices. Error: Keep safe input and offer retry. Success: terminate active access.
- **Form validation** — Prevent privilege escalation and disabling the last admin.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-053](07_api_documentation.md#api-053), [API-054](07_api_documentation.md#api-054), [API-055](07_api_documentation.md#api-055), [API-056](07_api_documentation.md#api-056)

### P-85

**Admin · Variants**

- **Goal** — Define a sellable SKU.
- **Data shown** — Product, color, size and stock code.
- **Components** — Search, record list and editor.
- **User actions → result** — Save combination → make available for pricing.
- **States** — Loading: reserve space for product. Empty: Show available choices. Error: Keep safe input and offer retry. Success: make available for pricing.
- **Form validation** — Unique SKU and option combination, omit sku to generate.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Use a list beside the detail panel.
- **API used** — [API-077](07_api_documentation.md#api-077), [API-078](07_api_documentation.md#api-078), [API-079](07_api_documentation.md#api-079), [API-080](07_api_documentation.md#api-080)

### P-86

**Forgot Password**

- **Goal** — Request a reset and see a generic acknowledgement.
- **Data shown** — Email and submit button.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Request a reset and see a generic acknowledgement → show the saved result.
- **States** — Loading: reserve space for email and submit button. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Respond identically for unknown accounts.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-007](07_api_documentation.md#api-007)

### P-87

**Login**

- **Goal** — Sign in and merge the guest basket.
- **Data shown** — Email, password and recovery link.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Submit credentials → restore basket and return to shopping.
- **States** — Loading: reserve space for email. Empty: Prompt for credentials. Error: Show a generic sign-in error. Success: restore basket and return to shopping.
- **Form validation** — Check active customer credentials and set cookies. Consume guest proof once and flag excess quantity.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-203](07_api_documentation.md#api-203), [API-003](07_api_documentation.md#api-003), [API-027](07_api_documentation.md#api-027)

### P-88

**Register**

- **Goal** — Create an account and request verification.
- **Data shown** — Name, email, password and Bangladesh mobile number.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Create an account and request verification → show the saved result.
- **States** — Loading: reserve space for name. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Require a Bangladesh mobile number. Normalize email and return the same acknowledgement on duplicate registration.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-001](07_api_documentation.md#api-001)

### P-89

**Reset Password**

- **Goal** — Set a new password and return to login.
- **Data shown** — Reset proof and matching password fields.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Set a new password and return to login → show the saved result.
- **States** — Loading: reserve space for reset proof and matching password fields. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Consume recovery proof and revoke sessions.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-008](07_api_documentation.md#api-008)

### P-90

**Verify Email**

- **Goal** — Verify ownership or request another link.
- **Data shown** — Verification result and resend control.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Verify ownership or request another link → show the saved result.
- **States** — Loading: reserve space for verification result and resend control. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Consume an unexpired verification token once. Return generic acknowledgement and invalidate older proof.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-002](07_api_documentation.md#api-002), [API-196](07_api_documentation.md#api-196)

### P-91

**Checkout**

- **Goal** — Confirm a fresh quote and place one order.
- **Data shown** — Address, shipping, coupon, payment and total.
- **Components** — Address selector, delivery options, coupon, payment selector and total.
- **User actions → result** — Place order → show COD receipt or continue to the gateway.
- **States** — Loading: reserve space for address. Empty: Return to basket. Error: Refresh the quote and request confirmation. Success: show COD receipt or continue to the gateway.
- **Form validation** — Validate zone, stock, coupon and active prices. Pass a coupon code only when applying a discount. Require owned unexpired quote. Reprice and reserve atomically. COD starts confirmed; evaluate risk on placement and require review clearance before packing. A guest enters an inline address. Offer saved addresses only after login.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-031](07_api_documentation.md#api-031), [API-032](07_api_documentation.md#api-032), [API-067](07_api_documentation.md#api-067), [API-123](07_api_documentation.md#api-123), [API-014](07_api_documentation.md#api-014)

### P-92

**Order Success**

- **Goal** — Open the receipt or print an invoice.
- **Data shown** — Order number, lines, total and next step.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open the receipt or print an invoice → display the selected content.
- **States** — Loading: reserve space for order number. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-034](07_api_documentation.md#api-034), [API-036](07_api_documentation.md#api-036)

### P-93

**Payment · Failed**

- **Goal** — Check status before retrying an unpaid attempt.
- **Data shown** — Failure reason and safe retry button.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Check status before retrying an unpaid attempt → show the saved result.
- **States** — Loading: reserve space for failure reason and safe retry button. Empty: No active payment. Error: Recheck payment before retrying. Success: show the saved result.
- **Form validation** — Use stored BDT total for an owned unpaid order with live hold.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-038](07_api_documentation.md#api-038), [API-037](07_api_documentation.md#api-037)

### P-94

**Payment**

- **Goal** — Continue to the selected gateway.
- **Data shown** — Amount, provider and payment status.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Continue to the selected gateway → show the saved result.
- **States** — Loading: reserve space for amount. Empty: No active payment. Error: Recheck payment before retrying. Success: show the saved result.
- **Form validation** — Use stored BDT total for an owned unpaid order with live hold.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-037](07_api_documentation.md#api-037), [API-038](07_api_documentation.md#api-038)

### P-95

**Payment · Success**

- **Goal** — Check verification before opening receipt.
- **Data shown** — Pending or verified state and order link.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open receipt → show pending until verified.
- **States** — Loading: reserve space for pending or verified state and order link. Empty: No active payment. Error: Recheck payment before retrying. Success: show pending until verified.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-038](07_api_documentation.md#api-038), [API-034](07_api_documentation.md#api-034)

### P-96

**About**

- **Goal** — Read about and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read about and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-97

**Best Sellers**

- **Goal** — Open a garment from best sellers.
- **Data shown** — Filtered cards, price and sort menu.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a garment from best sellers → display the selected content.
- **States** — Loading: reserve space for filtered cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-072](07_api_documentation.md#api-072)

### P-98

**Cart**

- **Goal** — Update quantity and proceed to checkout.
- **Data shown** — Lines, availability, subtotal and remove buttons.
- **Components** — Variant rows, quantity controls and checkout summary.
- **User actions → result** — Edit count → refresh subtotal and availability.
- **States** — Loading: reserve space for lines. Empty: Browse new arrivals. Error: Flag unavailable lines and preserve other items. Success: refresh subtotal and availability.
- **Form validation** — ID identifies a sellable variant and quantity is positive. ID identifies a variant in this basket.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-024](07_api_documentation.md#api-024), [API-025](07_api_documentation.md#api-025), [API-026](07_api_documentation.md#api-026)

### P-99

**Cart · Recover**

- **Goal** — Restore a recoverable basket.
- **Data shown** — Recovered SKU lines, current prices and unavailable item notices.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Restore a recoverable basket → show the saved result.
- **States** — Loading: reserve space for recovered sku lines. Empty: Return to the current basket. Error: Show expired or already-used link and require sign-in where needed. Success: show the saved result.
- **Form validation** — Consume unexpired token bound to owner proof once. Require account sign-in for customer carts. Merge available lines and reprice without stock reservation; use existing guest or authenticated account proof in addition to the link token.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-221](07_api_documentation.md#api-221), [API-024](07_api_documentation.md#api-024)

### P-100

**Categories · Detail**

- **Goal** — Filter products within this category.
- **Data shown** — Breadcrumb, filters and matching cards.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Filter products within this category → display the selected content.
- **States** — Loading: reserve space for breadcrumb. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-082](07_api_documentation.md#api-082), [API-072](07_api_documentation.md#api-072)

### P-101

**Categories**

- **Goal** — Choose a category to narrow the catalog.
- **Data shown** — Category tiles and subcategory links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Choose a category to narrow the catalog → display the selected content.
- **States** — Loading: reserve space for category tiles and subcategory links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-081](07_api_documentation.md#api-081)

### P-102

**Collections · Detail**

- **Goal** — Choose a garment from the range.
- **Data shown** — Collection story and ordered product cards.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Choose a garment from the range → display the selected content.
- **States** — Loading: reserve space for collection story and ordered product cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-092](07_api_documentation.md#api-092), [API-072](07_api_documentation.md#api-072)

### P-103

**Collections**

- **Goal** — Open a seasonal range.
- **Data shown** — Collection tiles and titles.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a seasonal range → display the selected content.
- **States** — Loading: reserve space for collection tiles and titles. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-091](07_api_documentation.md#api-091)

### P-104

**Contact**

- **Goal** — Read contact and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read contact and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-105

**Exchange Policy**

- **Goal** — Read exchange policy and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read exchange policy and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-106

**FAQ**

- **Goal** — Read faq and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read faq and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-107

**Lookbooks · Detail**

- **Goal** — Open a linked garment.
- **Data shown** — Outfit gallery and product links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a linked garment → display the selected content.
- **States** — Loading: reserve space for outfit gallery and product links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-163](07_api_documentation.md#api-163)

### P-108

**Lookbooks**

- **Goal** — Choose an outfit story.
- **Data shown** — Cover images and localized titles.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Choose an outfit story → display the selected content.
- **States** — Loading: reserve space for cover images and localized titles. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-162](07_api_documentation.md#api-162)

### P-109

**New Arrivals**

- **Goal** — Open a garment from new arrivals.
- **Data shown** — Filtered cards, price and sort menu.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a garment from new arrivals → display the selected content.
- **States** — Loading: reserve space for filtered cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-072](07_api_documentation.md#api-072)

### P-110

**Offers**

- **Goal** — Open an eligible promotion.
- **Data shown** — Offer terms and qualifying items.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open an eligible promotion → display the selected content.
- **States** — Loading: reserve space for offer terms and qualifying items. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-157](07_api_documentation.md#api-157), [API-072](07_api_documentation.md#api-072)

### P-111

**Home**

- **Goal** — Follow a featured collection to its products.
- **Data shown** — Banner carousel and garment cards.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Follow a featured collection to its products → display the selected content.
- **States** — Loading: reserve space for banner carousel and garment cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-157](07_api_documentation.md#api-157), [API-072](07_api_documentation.md#api-072), [API-049](07_api_documentation.md#api-049)

### P-112

**Privacy Policy**

- **Goal** — Read privacy policy and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read privacy policy and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-113

**Products · Detail**

- **Goal** — Select a size and color and add an available SKU.
- **Data shown** — Gallery, guide, options, price, ratings and stock.
- **Components** — Gallery, option picker, guide drawer and purchase bar.
- **User actions → result** — Choose options → enable Add to cart only for available combinations.
- **States** — Loading: reserve space for gallery. Empty: Show sold out. Error: Refresh size availability. Success: enable Add to cart only for available combinations.
- **Form validation** — ID identifies a sellable variant and quantity is positive. ID identifies a published product.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-018](07_api_documentation.md#api-018), [API-171](07_api_documentation.md#api-171), [API-025](07_api_documentation.md#api-025), [API-029](07_api_documentation.md#api-029)

### P-114

**Products**

- **Goal** — Open a garment from products.
- **Data shown** — Filtered cards, price and sort menu.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a garment from products → display the selected content.
- **States** — Loading: reserve space for filtered cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-072](07_api_documentation.md#api-072)

### P-115

**Return Policy**

- **Goal** — Read return policy and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read return policy and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-116

**Sale**

- **Goal** — Open a garment from sale.
- **Data shown** — Filtered cards, price and sort menu.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a garment from sale → display the selected content.
- **States** — Loading: reserve space for filtered cards. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-072](07_api_documentation.md#api-072)

### P-117

**Search**

- **Goal** — Find products by name and variant.
- **Data shown** — Search field, suggestions and filters.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Apply filters → refresh matching variants.
- **States** — Loading: reserve space for search field. Empty: Clear size and color filters. Error: Keep the exact query for retry. Success: refresh matching variants.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-019](07_api_documentation.md#api-019), [API-020](07_api_documentation.md#api-020)

### P-118

**Shipping Policy**

- **Goal** — Read shipping policy and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read shipping policy and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-119

**Size Guide**

- **Goal** — Compare measurements before choosing a size.
- **Data shown** — Chart, units and measuring instructions.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Compare measurements before choosing a size → display the selected content.
- **States** — Loading: reserve space for chart. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-097](07_api_documentation.md#api-097)

### P-120

**Terms And Conditions**

- **Goal** — Read terms and conditions and return to the store.
- **Data shown** — Localized content and support links.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Read terms and conditions and return to the store → display the selected content.
- **States** — Loading: reserve space for localized content and support links. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-176](07_api_documentation.md#api-176)

### P-121

**Wishlist**

- **Goal** — Choose a size before moving a favorite to cart.
- **Data shown** — Saved garments and variant selector.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Choose an available size → add that SKU to the basket.
- **States** — Loading: reserve space for saved garments and variant selector. Empty: Show available choices. Error: Keep safe input and offer retry. Success: add that SKU to the basket.
- **Form validation** — Delete only the owned link. ID identifies a sellable variant and quantity is positive.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-028](07_api_documentation.md#api-028), [API-030](07_api_documentation.md#api-030), [API-025](07_api_documentation.md#api-025)

### P-122

**Account · Addresses**

- **Goal** — Save a valid destination or change the default.
- **Data shown** — Address cards and cascading location selectors.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Set default → mark only the selected address of that kind.
- **States** — Loading: reserve space for address cards and cascading location selectors. Empty: Show available choices. Error: Keep safe input and offer retry. Success: mark only the selected address of that kind.
- **Form validation** — Validate active location chain and switch default atomically. Preserve historical orders and enforce ownership. Never alter previous order snapshots.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-014](07_api_documentation.md#api-014), [API-015](07_api_documentation.md#api-015), [API-016](07_api_documentation.md#api-016), [API-017](07_api_documentation.md#api-017), [API-067](07_api_documentation.md#api-067)

### P-123

**Account · Exchanges**

- **Goal** — Request an alternative size or color.
- **Data shown** — Eligible lines, replacement variants and progress.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Request an alternative size or color → show the saved result.
- **States** — Loading: reserve space for eligible lines. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Create linked return and require same garment and price.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-189](07_api_documentation.md#api-189), [API-043](07_api_documentation.md#api-043)

### P-124

**Account · Notifications**

- **Goal** — Read a notice and clear its unread badge.
- **Data shown** — Dated messages and unread count.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Read a notice and clear its unread badge → show the saved result.
- **States** — Loading: reserve space for dated messages and unread count. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Owner only.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-192](07_api_documentation.md#api-192), [API-048](07_api_documentation.md#api-048)

### P-125

**Account · Orders · Detail**

- **Goal** — Track, cancel an eligible order or review an item.
- **Data shown** — Timeline, invoice, tracking and line actions.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Track, cancel an eligible order or review an item → show the saved result.
- **States** — Loading: reserve space for timeline. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Lock order and release once. Queue paid cancellation for refund review. Check ownership, delivery, policy window and unclaimed quantity. One review per owned delivered line, stars 1 to 5.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-034](07_api_documentation.md#api-034), [API-035](07_api_documentation.md#api-035), [API-036](07_api_documentation.md#api-036), [API-042](07_api_documentation.md#api-042), [API-045](07_api_documentation.md#api-045)

### P-126

**Account · Orders**

- **Goal** — Open an order by number.
- **Data shown** — Date, amount and fulfillment state.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open an order by number → display the selected content.
- **States** — Loading: reserve space for date. Empty: Offer a catalog link. Error: Retry history lookup. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-033](07_api_documentation.md#api-033)

### P-127

**Account**

- **Goal** — Open a recent order.
- **Data shown** — Profile summary and order shortcuts.
- **Components** — Heading, content list and navigation links.
- **User actions → result** — Open a recent order → display the selected content.
- **States** — Loading: reserve space for profile summary and order shortcuts. Empty: Show no matching records. Error: Retry the read without losing filters. Success: display the selected content.
- **Form validation** — No form input. Validate route and filter values.
- **Mobile layout** — Single column with collapsible navigation.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-012](07_api_documentation.md#api-012), [API-033](07_api_documentation.md#api-033)

### P-128

**Account · Privacy · Data Requests**

- **Goal** — Request personal data access or deletion.
- **Data shown** — Request type, identity check, progress and prepared download.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Request personal data access or deletion → show the saved result.
- **States** — Loading: reserve space for request type. Empty: Show available choices. Error: Reauthenticate or review the pending request. Success: show the saved result.
- **Form validation** — Require recent reauthentication; kind access or deletion, only one active request of same kind.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-242](07_api_documentation.md#api-242), [API-243](07_api_documentation.md#api-243), [API-244](07_api_documentation.md#api-244)

### P-129

**Account · Privacy**

- **Goal** — Manage current privacy consent.
- **Data shown** — Policy version, optional purposes and recorded decisions.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Manage current privacy consent → show the saved result.
- **States** — Loading: reserve space for policy version. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Require current policy version and recognized optional purpose. Append decision only on change; no bundled or preselected consent.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-240](07_api_documentation.md#api-240), [API-241](07_api_documentation.md#api-241)

### P-130

**Account · Profile**

- **Goal** — Update account contact details.
- **Data shown** — Name, phone and preferred locale.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Save → show updated name and phone.
- **States** — Loading: reserve space for name. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show updated name and phone.
- **Form validation** — Accept bn or en and a Bangladesh mobile number.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-012](07_api_documentation.md#api-012), [API-013](07_api_documentation.md#api-013)

### P-131

**Account · Returns**

- **Goal** — Submit eligible units and follow repayment.
- **Data shown** — Delivered lines, reasons and return status.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Submit eligible units and follow repayment → show the saved result.
- **States** — Loading: reserve space for delivered lines. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Check ownership, delivery, policy window and unclaimed quantity. Derive amount from eligible owned return and original payment.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-188](07_api_documentation.md#api-188), [API-042](07_api_documentation.md#api-042), [API-044](07_api_documentation.md#api-044), [API-190](07_api_documentation.md#api-190)

### P-132

**Account · Reviews**

- **Goal** — Revise feedback for moderation.
- **Data shown** — Star selection and review body.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Revise feedback for moderation → show the saved result.
- **States** — Loading: reserve space for star selection and review body. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Owner only. Reopen moderation.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-191](07_api_documentation.md#api-191), [API-046](07_api_documentation.md#api-046)

### P-133

**Account · Settings**

- **Goal** — Change password, revoke sessions or manage alerts.
- **Data shown** — Sessions and channel switches.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Change password, revoke sessions or manage alerts → show the saved result.
- **States** — Loading: reserve space for sessions and channel switches. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Verify current password before revoking previous sessions. Only the session owner may revoke it. Required security alerts remain enabled. Clear cookies and invalidate refresh proof.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-009](07_api_documentation.md#api-009), [API-010](07_api_documentation.md#api-010), [API-011](07_api_documentation.md#api-011), [API-047](07_api_documentation.md#api-047), [API-006](07_api_documentation.md#api-006)

### P-134

**Account · Support · Detail**

- **Goal** — Read conversation and reply.
- **Data shown** — Ordered messages, current status and reply input.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Read conversation and reply → show the saved result.
- **States** — Loading: reserve space for ordered messages. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Owner only, reject closed ticket unless reopened by staff.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-234](07_api_documentation.md#api-234), [API-235](07_api_documentation.md#api-235)

### P-135

**Account · Support · New**

- **Goal** — Submit a support request.
- **Data shown** — Subject, optional owned order and message.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Submit a support request → show the saved result.
- **States** — Loading: reserve space for subject. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Subject and body length bounded; orderId optional and must belong to caller.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-233](07_api_documentation.md#api-233), [API-033](07_api_documentation.md#api-033)

### P-136

**Account · Support**

- **Goal** — Open or select a support ticket.
- **Data shown** — Ticket subject, date and current status.
- **Components** — Labeled fields, validation summary and primary action.
- **User actions → result** — Open or select a support ticket → show the saved result.
- **States** — Loading: reserve space for ticket subject. Empty: Show available choices. Error: Keep safe input and offer retry. Success: show the saved result.
- **Form validation** — Subject and body length bounded; orderId optional and must belong to caller.
- **Mobile layout** — Stack fields above the primary action.
- **Desktop layout** — Place the summary beside the main content.
- **API used** — [API-232](07_api_documentation.md#api-232), [API-233](07_api_documentation.md#api-233)

## 5. Shared Components

| Component | Used in | Variants |
| --- | --- | --- |
| Header / Nav | Store and admin | Category menu, account, staff sidebar |
| Product card | Catalog and favorites | Available, sale, unavailable |
| Button | Forms and checkout | Primary, secondary, disabled, busy |
| Form field | Account, checkout and staff | Text, select, number, invalid |
| Toast / Alert | Mutations and failures | Success, warning, persistent error |

## 6. Responsive & Accessibility Notes

Proposed widths: mobile below 768 px, tablet from 768 px and desktop from 1024 px. Aim for 44 px touch areas. Use visible keyboard focus, accessible field errors and 4.5:1 normal text contrast. Announce cart and payment updates. Verify Bangla wrapping and both themes.

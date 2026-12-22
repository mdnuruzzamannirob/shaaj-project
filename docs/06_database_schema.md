# 06. Database Schema & ER Diagram

| Field | Value |
| --- | --- |
| Document ID | DOC-06 |
| Phase | Design |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-21 |

## 1. Overview

PostgreSQL · snake_case · application-generated UUID primary keys. Names and descriptions use language-keyed JSON objects. For products, derive related items from shared categories or collections. Store public policy text under allowlisted settings keys. Amounts are integer paisa in BDT. Store instants in UTC. Archive referenced records. Restrict deletes and updates of referenced keys. Expire credentials and anonymous data under the retention policy.

## 2. ER Diagram

Each diagram shows the incoming relationships for its group. Repeated parent names refer to the same table. The table specs define the columns.

### Identity

```mermaid
erDiagram
USERS {
 uuid id PK
}
ROLES {
 uuid id PK
}
PERMISSIONS {
 uuid id PK
}
USERS ||--o{ USER_ROLES : "user_id"
ROLES ||--o{ USER_ROLES : "role_id"
ROLES ||--o{ ROLE_PERMISSIONS : "role_id"
PERMISSIONS ||--o{ ROLE_PERMISSIONS : "permission_id"
USERS ||--o{ SESSIONS : "user_id"
USERS ||--o{ TOKENS : "user_id"
USERS ||--o| CUSTOMERS : "user_id"
LOCATIONS |o--o{ LOCATIONS : "parent_id"
CUSTOMERS ||--o{ ADDRESSES : "customer_id"
LOCATIONS ||--o{ ADDRESSES : "location_id"
```

### Catalog

```mermaid
erDiagram
MEDIA {
 uuid id PK
}
CATEGORIES |o--o{ CATEGORIES : "parent_id"
SIZE_GUIDES {
 uuid id PK
}
SIZE_GUIDES |o--o{ PRODUCTS : "size_guide_id"
PRODUCTS ||--o{ PRODUCT_CATEGORIES : "product_id"
CATEGORIES ||--o{ PRODUCT_CATEGORIES : "category_id"
PRODUCTS ||--o{ PRODUCT_MEDIA : "product_id"
MEDIA ||--o{ PRODUCT_MEDIA : "media_id"
ATTRIBUTES {
 uuid id PK
}
PRODUCTS ||--o{ VARIANTS : "product_id"
COLLECTIONS {
 uuid id PK
}
COLLECTIONS ||--o{ COLLECTION_ITEMS : "collection_id"
PRODUCTS ||--o{ COLLECTION_ITEMS : "product_id"
MEDIA ||--o{ BANNERS : "media_id"
LOOKBOOKS {
 uuid id PK
}
LOOKBOOKS ||--o{ LOOKS : "lookbook_id"
MEDIA ||--o{ LOOKS : "media_id"
PRODUCTS ||--o{ LOOKS : "product_id"
```

### Purchasing and stock

```mermaid
erDiagram
SUPPLIERS {
 uuid id PK
}
SUPPLIERS ||--o{ PURCHASES : "supplier_id"
PURCHASES ||--o{ PURCHASE_LINES : "purchase_id"
VARIANTS ||--o{ PURCHASE_LINES : "variant_id"
WAREHOUSES {
 uuid id PK
}
PURCHASES ||--o{ RECEIPTS : "purchase_id"
WAREHOUSES ||--o{ RECEIPTS : "warehouse_id"
USERS ||--o{ RECEIPTS : "staff_id"
RECEIPTS ||--o{ RECEIPT_LINES : "receipt_id"
PURCHASE_LINES ||--o{ RECEIPT_LINES : "line_id"
WAREHOUSES ||--o{ STOCK : "warehouse_id"
VARIANTS ||--o{ STOCK : "variant_id"
STOCK ||--o{ MOVEMENTS : "stock_id"
USERS |o--o{ MOVEMENTS : "staff_id"
RECEIPT_LINES |o--o{ MOVEMENTS : "receipt_line_id"
ORDER_LINES |o--o{ MOVEMENTS : "order_line_id"
STOCK_LOTS |o--o{ MOVEMENTS : "lot_id"
```

### Offers

```mermaid
erDiagram
VARIANTS ||--o| PRICES : "variant_id"
TAXES {
 uuid id PK
}
PROMOTIONS {
 uuid id PK
}
COUPONS {
 uuid id PK
}
```

### Basket and delivery

```mermaid
erDiagram
CUSTOMERS |o--o{ CARTS : "customer_id"
CARTS ||--o{ CART_LINES : "cart_id"
VARIANTS ||--o{ CART_LINES : "variant_id"
CUSTOMERS ||--o{ WISHLIST : "customer_id"
PRODUCTS ||--o{ WISHLIST : "product_id"
ZONES {
 uuid id PK
}
ZONES ||--o{ ZONE_LOCATIONS : "zone_id"
LOCATIONS ||--o| ZONE_LOCATIONS : "location_id"
ZONES ||--o{ SHIPPING_METHODS : "zone_id"
```

### Checkout and orders

```mermaid
erDiagram
CARTS ||--o{ QUOTES : "cart_id"
SHIPPING_METHODS ||--o{ QUOTES : "method_id"
COUPONS |o--o{ QUOTES : "coupon_id"
QUOTES ||--o| ORDERS : "quote_id"
CUSTOMERS |o--o{ ORDERS : "customer_id"
ORDERS ||--o{ ORDER_LINES : "order_id"
VARIANTS ||--o{ ORDER_LINES : "variant_id"
ORDERS ||--o{ ORDER_EVENTS : "order_id"
USERS |o--o{ ORDER_EVENTS : "actor_id"
ORDER_LINES ||--o{ RESERVATIONS : "line_id"
STOCK ||--o{ RESERVATIONS : "stock_id"
EXCHANGES |o--o{ RESERVATIONS : "exchange_id"
COUPONS ||--o{ REDEMPTIONS : "coupon_id"
ORDERS ||--o| REDEMPTIONS : "order_id"
ORDERS ||--o{ PAYMENTS : "order_id"
PAYMENTS ||--o| SETTLEMENTS : "payment_id"
```

### Payment and after-sales

```mermaid
erDiagram
ORDERS ||--o{ SHIPMENTS : "order_id"
SHIPMENTS ||--o{ SHIPMENT_EVENTS : "shipment_id"
ORDER_LINES ||--o{ RETURNS : "line_id"
RETURNS ||--o| EXCHANGES : "return_id"
VARIANTS ||--o{ EXCHANGES : "variant_id"
STOCK |o--o{ EXCHANGES : "stock_id"
SHIPMENTS |o--o{ EXCHANGES : "shipment_id"
PAYMENTS ||--o{ REFUNDS : "payment_id"
RETURNS |o--o{ REFUNDS : "return_id"
ORDER_LINES ||--o| REVIEWS : "line_id"
CUSTOMERS ||--o{ REVIEWS : "customer_id"
USERS |o--o{ NOTIFICATIONS : "user_id"
ORDERS |o--o{ VISITS : "order_id"
```

### Operations

```mermaid
erDiagram
SETTINGS {
 uuid id PK
}
USERS ||--o{ AUDIT : "actor_id"
CALLBACKS {
 uuid id PK
}
IDEMPOTENCY {
 uuid id PK
}
OUTBOX {
 uuid id PK
}
```

### Stock inspections and supplier returns

```mermaid
erDiagram
RECEIPT_LINES ||--o{ STOCK_LOTS : "receipt_line_id"
STOCK ||--o{ STOCK_LOTS : "stock_id"
STOCK_LOTS ||--o{ INSPECTIONS : "lot_id"
USERS ||--o{ INSPECTIONS : "inspector_id"
STOCK_LOTS ||--o{ DAMAGE_EVENTS : "lot_id"
ORDER_LINES |o--o{ DAMAGE_EVENTS : "order_line_id"
USERS ||--o{ DAMAGE_EVENTS : "actor_id"
SUPPLIERS ||--o{ PURCHASE_RETURNS : "supplier_id"
USERS |o--o{ PURCHASE_RETURNS : "approved_by"
PURCHASE_RETURNS ||--o{ PURCHASE_RETURN_LINES : "purchase_return_id"
STOCK_LOTS ||--o{ PURCHASE_RETURN_LINES : "lot_id"
```

### Supplier liabilities

```mermaid
erDiagram
SUPPLIERS ||--o{ SUPPLIER_ENTRIES : "supplier_id"
RECEIPTS |o--o{ SUPPLIER_ENTRIES : "receipt_id"
PURCHASE_RETURNS |o--o{ SUPPLIER_ENTRIES : "purchase_return_id"
SUPPLIER_INVOICES |o--o{ SUPPLIER_ENTRIES : "invoice_id"
USERS |o--o{ SUPPLIER_ENTRIES : "actor_id"
SUPPLIERS ||--o{ SUPPLIER_INVOICES : "supplier_id"
SUPPLIER_INVOICES ||--o{ SUPPLIER_INVOICE_RECEIPTS : "invoice_id"
RECEIPTS ||--o| SUPPLIER_INVOICE_RECEIPTS : "receipt_id"
SUPPLIER_ENTRIES ||--o{ SUPPLIER_PAYMENT_ALLOCATIONS : "payment_entry_id"
SUPPLIER_ENTRIES ||--o{ SUPPLIER_PAYMENT_ALLOCATIONS : "receipt_entry_id"
```

### Costs, income and expenses

```mermaid
erDiagram
STOCK_LOTS ||--o{ COST_ISSUES : "lot_id"
ORDER_LINES ||--o{ COST_ISSUES : "order_line_id"
SHIPMENTS ||--o{ COST_ISSUES : "shipment_id"
COST_ISSUES ||--o{ COST_RECOVERIES : "issue_id"
RETURNS |o--o{ COST_RECOVERIES : "return_id"
SHIPMENTS ||--o{ COST_RECOVERIES : "shipment_id"
ORDERS |o--o{ FINANCIAL_EVENTS : "order_id"
ORDER_LINES |o--o{ FINANCIAL_EVENTS : "order_line_id"
COST_ISSUES |o--o{ FINANCIAL_EVENTS : "cost_issue_id"
COST_RECOVERIES |o--o{ FINANCIAL_EVENTS : "cost_recovery_id"
REFUNDS |o--o{ FINANCIAL_EVENTS : "refund_id"
EXPENSES |o--o{ FINANCIAL_EVENTS : "expense_id"
DAMAGE_EVENTS |o--o{ FINANCIAL_EVENTS : "damage_id"
SETTLEMENTS |o--o{ FINANCIAL_EVENTS : "settlement_id"
COD_BATCH_LINES |o--o{ FINANCIAL_EVENTS : "cod_line_id"
EXPENSE_CATEGORIES {
 uuid id PK
}
EXPENSE_CATEGORIES ||--o{ EXPENSES : "category_id"
USERS ||--o{ EXPENSES : "actor_id"
EXPENSES |o--o{ EXPENSES : "reverses_id"
EXPENSES |o--o{ EXPENSES : "corrected_from_id"
```

### Courier statements and cart recovery

```mermaid
erDiagram
COD_BATCHES {
 uuid id PK
}
COD_BATCHES ||--o{ COD_BATCH_LINES : "batch_id"
SHIPMENTS |o--o{ COD_BATCH_LINES : "shipment_id"
PAYMENTS |o--o{ COD_BATCH_LINES : "payment_id"
CARTS ||--o{ ABANDONED_CARTS : "cart_id"
```

### Support, risk, privacy and recovery

```mermaid
erDiagram
CUSTOMERS ||--o{ SUPPORT_TICKETS : "customer_id"
ORDERS |o--o{ SUPPORT_TICKETS : "order_id"
USERS |o--o{ SUPPORT_TICKETS : "assigned_to"
SUPPORT_TICKETS ||--o{ SUPPORT_MESSAGES : "ticket_id"
USERS ||--o{ SUPPORT_MESSAGES : "author_id"
RISK_RULES {
 uuid id PK
}
ORDERS ||--o{ RISK_REVIEWS : "order_id"
USERS |o--o{ RISK_REVIEWS : "reviewer_id"
CUSTOMERS ||--o{ CONSENT_EVENTS : "customer_id"
CUSTOMERS ||--o{ DATA_REQUESTS : "customer_id"
USERS |o--o{ DATA_REQUESTS : "reviewer_id"
BACKUP_RUNS {
 uuid id PK
}
```

## 3. Table Inventory

| Table | Purpose | Owner module |
| --- | --- | --- |
| [users](#table-users) | Account identity and sign-in eligibility | users |
| [roles](#table-roles) | Staff permission bundle | roles |
| [permissions](#table-permissions) | Assignable action | permissions |
| [user_roles](#table-user_roles) | Granted staff roles | roles |
| [role_permissions](#table-role_permissions) | Actions included in each role | permissions |
| [sessions](#table-sessions) | Revocable login | auth |
| [tokens](#table-tokens) | One-time verification or recovery | auth |
| [customers](#table-customers) | Shopper contact and preferences | customers |
| [locations](#table-locations) | Delivery hierarchy | locations |
| [addresses](#table-addresses) | Reusable destination | addresses |
| [media](#table-media) | Validated image metadata | media |
| [categories](#table-categories) | Nested catalog navigation | categories |
| [size_guides](#table-size_guides) | Garment measurements | size-guides |
| [products](#table-products) | Localized garment descriptions | products |
| [product_categories](#table-product_categories) | Category memberships | products |
| [product_media](#table-product_media) | Ordered gallery | media |
| [attributes](#table-attributes) | Variant dimension | attributes |
| [variants](#table-variants) | Sellable options | variants |
| [collections](#table-collections) | Seasonal group | collections |
| [collection_items](#table-collection_items) | Ordered collection contents | collections |
| [banners](#table-banners) | Timed homepage slide | banners |
| [lookbooks](#table-lookbooks) | Outfit story | lookbooks |
| [looks](#table-looks) | Shoppable image | lookbooks |
| [suppliers](#table-suppliers) | Purchase source | suppliers |
| [purchases](#table-purchases) | Supplier commitment | purchases |
| [purchase_lines](#table-purchase_lines) | Ordered units and cost | purchases |
| [warehouses](#table-warehouses) | Stock holding location | inventory |
| [receipts](#table-receipts) | Confirmed inbound delivery | purchases |
| [receipt_lines](#table-receipt_lines) | Units counted on arrival | purchases |
| [stock](#table-stock) | Current balance per SKU and site | inventory |
| [movements](#table-movements) | Immutable physical changes | inventory |
| [prices](#table-prices) | Current SKU price and scheduled sale | pricing |
| [taxes](#table-taxes) | Configured tax treatment | taxes |
| [promotions](#table-promotions) | Timed campaign | promotions |
| [coupons](#table-coupons) | Code and redemption limits | coupons |
| [carts](#table-carts) | Open or converted basket | cart |
| [cart_lines](#table-cart_lines) | Requested variants | cart |
| [wishlist](#table-wishlist) | Saved product | wishlist |
| [zones](#table-zones) | Delivery coverage | shipping |
| [zone_locations](#table-zone_locations) | Serviceable areas | shipping |
| [shipping_methods](#table-shipping_methods) | Delivery price and carrier | shipping |
| [quotes](#table-quotes) | Time-limited checkout offer | checkout |
| [orders](#table-orders) | Placed order and locked totals | orders |
| [order_lines](#table-order_lines) | Receipt and refundable amounts | orders |
| [order_events](#table-order_events) | Order timeline | orders |
| [reservations](#table-reservations) | Allocated units | inventory |
| [redemptions](#table-redemptions) | Coupon usage ledger | coupons |
| [payments](#table-payments) | Collection attempt | payments |
| [settlements](#table-settlements) | Matched online provider payout; COD uses statement lines | payments |
| [shipments](#table-shipments) | Parcel handover and tracking | shipping |
| [shipment_lines](#table-shipment_lines) | Per-parcel allocation of held order quantities | shipping |
| [shipment_events](#table-shipment_events) | Carrier history | shipping |
| [returns](#table-returns) | Requested units and inspection | returns |
| [exchanges](#table-exchanges) | Replacement selection | exchanges |
| [refunds](#table-refunds) | Repayment attempt | refunds |
| [reviews](#table-reviews) | Moderated buyer feedback | reviews |
| [notifications](#table-notifications) | Message delivery per channel | notifications |
| [visits](#table-visits) | Anonymous conversion denominator | analytics |
| [settings](#table-settings) | Store and policy preferences | settings |
| [audit](#table-audit) | Privileged changes | audit |
| [callbacks](#table-callbacks) | Verified delivery receipts for external events | payments |
| [idempotency](#table-idempotency) | Recoverable mutation results | orders |
| [outbox](#table-outbox) | Committed work awaiting dispatch | notifications |
| [stock_lots](#table-stock_lots) | Receipt cost provenance by warehouse | inventory |
| [inspections](#table-inspections) | Inspected receipt-lot quantities | quality-control |
| [damage_events](#table-damage_events) | Recorded defect or disposal | quality-control |
| [purchase_returns](#table-purchase_returns) | Supplier return authorization | purchase-returns |
| [purchase_return_lines](#table-purchase_return_lines) | Units returned to supplier | purchase-returns |
| [supplier_entries](#table-supplier_entries) | Immutable receipt liability, payment and credit events | supplier-payables |
| [supplier_invoices](#table-supplier_invoices) | Supplier invoice verification against receipts | supplier-payables |
| [supplier_invoice_receipts](#table-supplier_invoice_receipts) | Receipts covered by invoice | supplier-payables |
| [supplier_payment_allocations](#table-supplier_payment_allocations) | Applied supplier payment amount | supplier-payables |
| [cost_issues](#table-cost_issues) | Historical lot cost of dispatched units | finance |
| [cost_recoveries](#table-cost_recoveries) | Restored or written-off dispatched cost | finance |
| [financial_events](#table-financial_events) | Immutable operational income and cost postings | finance |
| [expense_categories](#table-expense_categories) | Operating expense classification | expenses |
| [expenses](#table-expenses) | Expense entry or correction | expenses |
| [cod_batches](#table-cod_batches) | Courier settlement statement | payments |
| [cod_batch_lines](#table-cod_batch_lines) | Settlement matches by tracking reference | payments |
| [abandoned_carts](#table-abandoned_carts) | Recoverable cart lifecycle | cart |
| [support_tickets](#table-support_tickets) | Customer service conversation | support |
| [support_messages](#table-support_messages) | Ordered ticket reply | support |
| [risk_rules](#table-risk_rules) | Configured deterministic risk conditions | fraud-prevention |
| [risk_reviews](#table-risk_reviews) | Order assessment and clearance decision | fraud-prevention |
| [consent_events](#table-consent_events) | Purpose-specific permission history | privacy |
| [data_requests](#table-data_requests) | Verified customer privacy request | privacy |
| [backup_runs](#table-backup_runs) | Restricted operational backup or restore drill metadata | health |

## 4. Table Spec

### Table: users

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| email | text | No | Required | — | Unique | Email |
| display_name | text | Yes | NULL | — | — | Staff display name |
| password_hash | text | No | Required | — | — | Password hash |
| kind | text | No | Required | — | — | Classification |
| status | text | No | Required | — | — | Account identity and sign-in eligibility state |
| verified_at | timestamptz | Yes | NULL | — | — | Verified at |

**Indexes** — Primary key, unique email.

**On delete / update** — No outgoing foreign keys.

### Table: roles

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | Unique | Name |

**Indexes** — Primary key, unique name.

**On delete / update** — No outgoing foreign keys.

### Table: permissions

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| code | text | No | Required | — | Unique | Code |
| description | text | No | Required | — | — | Description |

**Indexes** — Primary key, unique code.

**On delete / update** — No outgoing foreign keys.

### Table: user_roles

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| user_id | uuid | No | Required | FK | Index | References users.id |
| role_id | uuid | No | Required | FK | Index | References roles.id |

**Indexes** — Primary key, user_id, role_id, unique (user_id, role_id).

**On delete / update** — Restrict referenced keys.

### Table: role_permissions

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| role_id | uuid | No | Required | FK | Index | References roles.id |
| permission_id | uuid | No | Required | FK | Index | References permissions.id |

**Indexes** — Primary key, role_id, permission_id, unique (role_id, permission_id).

**On delete / update** — Restrict referenced keys.

### Table: sessions

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Session family |
| created_at | timestamptz | No | now() | — | — | Creation time |
| user_id | uuid | No | Required | FK | Index | References users.id |
| expires_at | timestamptz | No | Required | — | — | Session expiry |
| revoked_at | timestamptz | Yes | NULL | — | — | Revoked at |

**Indexes** — Primary key, user_id.

**On delete / update** — Restrict referenced keys.

### Table: session_refresh_proofs

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| digest | text | No | Required | PK | Unique | Hash of the refresh proof |
| session_id | uuid | No | Required | FK | Index | References sessions.id |
| created_at | timestamptz | No | now() | — | — | Issued at |
| used_at | timestamptz | Yes | NULL | — | — | First rotation time |

Keep consumed digests until the session family expires so that a replay can revoke the family. Proofs are deleted with their session.

### Table: tokens

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| user_id | uuid | No | Required | FK | Index | References users.id |
| digest | text | No | Required | — | Unique | Digest |
| purpose | text | No | Required | — | — | Purpose |
| expires_at | timestamptz | No | Required | — | — | Expires at |
| used_at | timestamptz | Yes | NULL | — | — | Used at |

**Indexes** — Primary key, user_id, unique digest.

**On delete / update** — Restrict referenced keys.

### Table: customers

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| user_id | uuid | No | Required | FK | Unique | References users.id |
| name | text | No | Required | — | — | Name |
| phone | text | No | Required | — | — | Phone |
| locale | text | No | Required | — | — | Locale |
| preferences | jsonb | No | Required | — | — | Language and notification choices |

**Indexes** — Primary key, unique user_id.

**On delete / update** — Restrict referenced keys.

### Table: locations

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| parent_id | uuid | Yes | NULL | FK | Index | References locations.id |
| level | text | No | Required | — | — | Level |
| code | text | No | Required | — | Unique | Code |
| name | text | No | Required | — | — | Name |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key, parent_id, unique code.

**On delete / update** — Restrict referenced keys.

### Table: addresses

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| location_id | uuid | No | Required | FK | Index | References locations.id |
| recipient | text | No | Required | — | — | Recipient |
| phone | text | No | Required | — | — | Phone |
| street | text | No | Required | — | — | Street |
| kind | text | No | Required | — | — | Classification |
| is_default | boolean | No | Required | — | — | Is default |

**Indexes** — Primary key, customer_id, location_id.

**On delete / update** — Restrict referenced keys.

### Table: media

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| object_key | text | No | Required | — | Unique | Object key |
| mime | text | No | Required | — | — | Mime |
| bytes | integer | No | Required | — | > 0 | Bytes |
| alt_text | text | No | Required | — | — | Alt text |
| variants | jsonb | No | Required | — | — | Variants |

**Indexes** — Primary key, unique object_key.

**On delete / update** — No outgoing foreign keys.

### Table: categories

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| parent_id | uuid | Yes | NULL | FK | Index | References categories.id |
| slug | text | No | Required | — | Unique | Slug |
| names | jsonb | No | Required | — | — | Bangla and English names |
| featured | boolean | No | Required | — | — | Featured |

**Indexes** — Primary key, parent_id, unique slug.

**On delete / update** — Restrict referenced keys.

### Table: size_guides

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| unit | text | No | Required | — | — | Unit |
| rows | jsonb | No | Required | — | — | Rows |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

### Table: products

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| slug | text | No | Required | — | Unique | Slug |
| names | jsonb | No | Required | — | — | Bangla and English names |
| descriptions | jsonb | No | Required | — | — | Descriptions |
| details | jsonb | No | Required | — | — | Fabric, fit, care and search metadata |
| size_guide_id | uuid | Yes | NULL | FK | Index | References size_guides.id |
| featured | boolean | No | Required | — | — | Featured |
| status | text | No | Required | — | — | Localized garment descriptions state |
| published_at | timestamptz | Yes | NULL | — | — | Published at |

**Indexes** — Primary key, unique slug, size_guide_id.

**On delete / update** — Restrict referenced keys.

### Table: product_categories

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| product_id | uuid | No | Required | FK | Index | References products.id |
| category_id | uuid | No | Required | FK | Index | References categories.id |

**Indexes** — Primary key, product_id, category_id, unique (product_id, category_id).

**On delete / update** — Restrict referenced keys.

### Table: product_media

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| product_id | uuid | No | Required | FK | Index | References products.id |
| media_id | uuid | No | Required | FK | Index | References media.id |
| position | integer | No | Required | — | — | Position |

**Indexes** — Primary key, product_id, media_id, unique (product_id, position).

**On delete / update** — Restrict referenced keys.

### Table: attributes

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | Unique | Name |
| choices | jsonb | No | Required | — | — | Choices |

**Indexes** — Primary key, unique name.

**On delete / update** — No outgoing foreign keys.

### Table: variants

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| product_id | uuid | No | Required | FK | Index | References products.id |
| sku | text | No | Required | — | Unique | Sku |
| options | jsonb | No | Required | — | — | Canonical size and color values |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key, product_id, unique sku, unique (product_id, options).

**On delete / update** — Restrict referenced keys.

### Table: collections

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| slug | text | No | Required | — | Unique | Slug |
| names | jsonb | No | Required | — | — | Bangla and English names |
| featured | boolean | No | Required | — | — | Featured |
| starts_at | timestamptz | No | Required | — | — | Starts at |
| ends_at | timestamptz | Yes | NULL | — | — | Ends at |

**Indexes** — Primary key, unique slug.

**On delete / update** — No outgoing foreign keys.

### Table: collection_items

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| collection_id | uuid | No | Required | FK | Index | References collections.id |
| product_id | uuid | No | Required | FK | Index | References products.id |
| position | integer | No | Required | — | — | Position |

**Indexes** — Primary key, collection_id, product_id, unique (collection_id, product_id).

**On delete / update** — Restrict referenced keys.

### Table: banners

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| media_id | uuid | No | Required | FK | Index | References media.id |
| target | text | No | Required | — | — | Target |
| position | integer | No | Required | — | — | Position |
| starts_at | timestamptz | No | Required | — | — | Starts at |
| ends_at | timestamptz | Yes | NULL | — | — | Ends at |

**Indexes** — Primary key, media_id.

**On delete / update** — Restrict referenced keys.

### Table: lookbooks

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| slug | text | No | Required | — | Unique | Slug |
| titles | jsonb | No | Required | — | — | Titles |
| published_at | timestamptz | Yes | NULL | — | — | Published at |

**Indexes** — Primary key, unique slug.

**On delete / update** — No outgoing foreign keys.

### Table: looks

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| lookbook_id | uuid | No | Required | FK | Index | References lookbooks.id |
| media_id | uuid | No | Required | FK | Index | References media.id |
| product_id | uuid | No | Required | FK | Index | References products.id |
| position | integer | No | Required | — | — | Position |

**Indexes** — Primary key, lookbook_id, media_id, product_id.

**On delete / update** — Restrict referenced keys.

### Table: suppliers

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| phone | text | No | Required | — | — | Phone |
| email | text | No | Required | — | — | Email |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

### Table: purchases

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| supplier_id | uuid | No | Required | FK | Index | References suppliers.id |
| reference | text | No | Required | — | Unique | External or business identifier |
| status | text | No | Required | — | — | Supplier commitment state |

**Indexes** — Primary key, (supplier_id, created_at, id), unique reference.

**On delete / update** — Restrict referenced keys.

### Table: purchase_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| purchase_id | uuid | No | Required | FK | Index | References purchases.id |
| variant_id | uuid | No | Required | FK | Index | References variants.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| cost | bigint | No | Required | — | 0–9,007,199,254,740,991 | Unit cost in paisa |

**Indexes** — Primary key, variant_id, unique (purchase_id, variant_id).

**On delete / update** — Restrict referenced keys.

### Table: warehouses

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| code | text | No | Required | — | Unique | Code |
| name | text | No | Required | — | — | Name |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key, unique code.

**On delete / update** — No outgoing foreign keys.

### Table: receipts

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| purchase_id | uuid | No | Required | FK | Index | References purchases.id |
| warehouse_id | uuid | No | Required | FK | Index | References warehouses.id |
| reference | text | No | Required | — | Unique | External or business identifier |
| staff_id | uuid | No | Required | FK | Index | References users.id |
| received_at | timestamptz | No | Required | — | — | Received at |

**Indexes** — Primary key, purchase_id, warehouse_id, unique reference, staff_id.

**On delete / update** — Restrict referenced keys.

### Table: receipt_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| receipt_id | uuid | No | Required | FK | Index | References receipts.id |
| line_id | uuid | No | Required | FK | Index | References purchase_lines.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| unit_cost | bigint | No | Required | — | ≥ 0 | Unit cost in paisa |

**Indexes** — Primary key, receipt_id, line_id, unique (receipt_id, line_id).

**On delete / update** — Restrict referenced keys.

### Table: stock

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| warehouse_id | uuid | No | Required | FK | Index | References warehouses.id |
| variant_id | uuid | No | Required | FK | Index | References variants.id |
| on_hand | integer | No | 0 | — | ≥ 0 | Sellable on hand |
| reserved | integer | No | 0 | — | Between zero and on_hand | Reserved |
| threshold | integer | No | 0 | — | ≥ 0 | Threshold |

**Indexes** — Primary key, variant_id, unique (warehouse_id, variant_id).

**On delete / update** — Restrict referenced keys.

### Table: movements

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| stock_id | uuid | No | Required | FK | Index | References stock.id |
| delta | integer | No | Required | — | — | Signed change in physical units |
| reason | text | No | Required | — | — | Recorded justification |
| operation_key | text | No | Required | — | Unique | Operation key |
| staff_id | uuid | No | Required | FK | Index | References users.id |
| receipt_line_id | uuid | No | Required | FK | Index | References receipt_lines.id |
| lot_id | uuid | No | Required | FK | Index | References stock_lots.id |
| reference | uuid | No | Required | — | Index | Groups movements for one operation |
| kind | text | No | Required | — | — | Transfer side or adjustment |
| verified_count_ref | text | Yes | NULL | — | Unique per lot | Reference attested by the staff member for a positive correction |
| verified_count | integer | Yes | NULL | — | ≥ 0 | Counted sellable units for the lot |

**Indexes** — Primary key, stock_id, unique operation_key, staff_id, receipt_line_id, reference, unique (lot_id, verified_count_ref).

**On delete / update** — Restrict referenced keys. Shipment cost posting includes `order_line_id` provenance. System operations may extend the movement actor and source rules.

### Table: prices

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| variant_id | uuid | No | Required | FK | Unique | References variants.id |
| regular | bigint | No | Required | — | ≥ 0 | Regular in paisa |
| sale | bigint | Yes | NULL | — | ≥ 0 | Sale in paisa |
| starts_at | timestamptz | Yes | NULL | — | — | Starts at |
| ends_at | timestamptz | Yes | NULL | — | — | Ends at |

**Indexes** — Primary key, unique variant_id.

**On delete / update** — Restrict referenced keys.

### Table: taxes

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| rate_bp | integer | No | Required | — | 0–10000 | Basis points |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

### Table: promotions

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| rules | jsonb | No | Required | — | — | Eligibility and benefit terms |
| starts_at | timestamptz | No | Required | — | — | Starts at |
| ends_at | timestamptz | No | Required | — | — | Ends at |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

### Table: coupons

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| code | text | No | Required | — | Unique | Code |
| rules | jsonb | No | Required | — | — | Eligibility and benefit terms |
| max_uses | integer | No | Required | — | — | Max uses |
| starts_at | timestamptz | No | Required | — | — | Starts at |
| ends_at | timestamptz | No | Required | — | — | Ends at |

**Indexes** — Primary key, unique code.

**On delete / update** — No outgoing foreign keys.

### Table: carts

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| customer_id | uuid | Yes | NULL | FK | Index | References customers.id |
| guest_hash | text | Yes | NULL | — | — | Digest of guest ownership proof |
| guest_expires_at | timestamptz | Yes | NULL | — | — | Guest proof expiry; renewed on item updates |
| status | text | No | Required | — | — | Open or converted basket state |
| last_activity_at | timestamptz | No | Required | — | — | Last activity at |

**Indexes** — Primary key, customer_id, unique guest_hash and at most one open cart per customer. Customer carts carry no guest proof or guest expiry. Guest carts retain their expiry after a scheduled sweep clears the proof from a referenced cart.

Guest-to-customer merges are recorded in `cart_merges`, with a unique guest cart reference and a customer reference. The guest cart is marked merged in the same transaction as account line updates. Replays cannot apply the guest quantities again or transfer the proof to a different customer.

**On delete / update** — Restrict referenced keys.

### Table: cart_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| cart_id | uuid | No | Required | FK | Index | References carts.id |
| variant_id | uuid | No | Required | FK | Index | References variants.id |
| quantity | integer | No | Required | — | > 0 | Quantity |

**Indexes** — Primary key, cart_id, variant_id, unique (cart_id, variant_id).

**On delete / update** — Restrict referenced keys.

### Table: wishlist

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| product_id | uuid | No | Required | FK | Index | References products.id |

**Indexes** — Primary key, customer_id, product_id, unique (customer_id, product_id).

**On delete / update** — Restrict referenced keys.

### Table: zones

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

### Table: zone_locations

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| zone_id | uuid | No | Required | FK | Index | References zones.id |
| location_id | uuid | No | Required | FK | Unique | References locations.id |

**Indexes** — Primary key, zone_id, unique location_id.

**On delete / update** — Restrict referenced keys.

### Table: shipping_methods

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| zone_id | uuid | No | Required | FK | Index | References zones.id |
| carrier | text | No | Required | — | — | Carrier |
| name | text | No | Required | — | — | Name |
| fee | bigint | No | Required | — | ≥ 0 | Fee in paisa |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key, zone_id.

**On delete / update** — Restrict referenced keys.

### Table: quotes

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| cart_id | uuid | No | Required | FK | Index | References carts.id |
| method_id | uuid | No | Required | FK | Index | References shipping_methods.id |
| coupon_id | uuid | Yes | NULL | FK | Index | References coupons.id |
| address | jsonb | No | Required | — | — | Fixed destination and recipient |
| breakdown | jsonb | No | Required | — | — | SKU prices, reductions, rates and charges |
| total | bigint | No | Required | — | ≥ 0 | Total in paisa |
| expires_at | timestamptz | No | Required | — | — | Expires at |

**Indexes** — Primary key, cart_id, method_id, coupon_id.

**On delete / update** — Restrict referenced keys.

### Table: orders

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| number | text | No | Required | — | Unique | Number |
| quote_id | uuid | No | Required | FK | Unique | References quotes.id |
| customer_id | uuid | Yes | NULL | FK | Index | References customers.id |
| guest_hash | text | Yes | NULL | — | — | Digest of guest ownership proof |
| payment_method | text | No | Required | — | — | Selected collection method |
| status | text | No | Required | — | — | Placed order and locked totals state |
| address | jsonb | No | Required | — | — | Fixed destination and recipient |
| subtotal | bigint | No | Required | — | ≥ 0 | Subtotal in paisa |
| discount | bigint | No | Required | — | ≥ 0 | Discount in paisa |
| tax | bigint | No | Required | — | ≥ 0 | Tax in paisa |
| shipping | bigint | No | Required | — | ≥ 0 | Shipping in paisa |
| total | bigint | No | Required | — | ≥ 0 | Total in paisa |
| expires_at | timestamptz | Yes | NULL | — | — | Expires at |
| risk_status | text | No | Required | — | — | Risk status |
| risk_review_due_at | timestamptz | Yes | NULL | — | — | Risk review due at |
| delivered_at | timestamptz | Yes | NULL | — | — | Delivered at |

**Indexes** — Primary key, unique number, unique quote_id, customer_id.

The checkout snapshot and owner are required on orders linked to quotes. Existing stock-only records can omit these fields.

**On delete / update** — Restrict referenced keys.

### Table: order_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | No | Required | FK | Index | References orders.id |
| variant_id | uuid | No | Required | FK | Index | References variants.id |
| sku | text | No | Required | — | — | Sku |
| name | text | No | Required | — | — | Name |
| options | jsonb | No | Required | — | — | Canonical size and color values |
| quantity | integer | No | Required | — | > 0 | Quantity |
| unit_price | bigint | No | Required | — | ≥ 0 | Unit price in paisa |
| discount | bigint | No | Required | — | ≥ 0 | Discount in paisa |
| tax | bigint | No | Required | — | ≥ 0 | Tax in paisa |

**Indexes** — Primary key, order_id, variant_id.

Checkout-created lines store the complete merchandise and price snapshot. Existing stock-only lines can omit snapshot fields.

**On delete / update** — Restrict referenced keys.

### Table: order_events

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | No | Required | FK | Index | References orders.id |
| status | text | No | Required | — | — | Order timeline state |
| actor_id | uuid | Yes | NULL | FK | Index | References users.id |
| reason | text | No | Required | — | — | Recorded justification |

**Indexes** — Primary key, order_id, actor_id.

**On delete / update** — Restrict referenced keys.

### Table: reservations

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| line_id | uuid | No | Required | FK | Index | References order_lines.id |
| stock_id | uuid | No | Required | FK | Index | References stock.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| status | text | No | Required | — | — | Allocated units state |
| expires_at | timestamptz | Yes | NULL | — | — | Expires at |
| exchange_id | uuid | Yes | NULL | FK | Index | References exchanges.id |

**Indexes** — Primary key, line_id, stock_id, exchange_id.

**On delete / update** — Restrict referenced keys.

### Table: redemptions

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| coupon_id | uuid | No | Required | FK | Index | References coupons.id |
| order_id | uuid | No | Required | FK | Unique | References orders.id |
| status | text | No | Required | — | — | Coupon usage ledger state |

**Indexes** — Primary key, coupon_id, unique order_id.

**On delete / update** — Restrict referenced keys.

### Table: payments

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | No | Required | FK | Index | References orders.id |
| provider | text | No | Required | — | — | Provider |
| reference | text | Yes | NULL | — | — | External or business identifier |
| amount | bigint | No | Required | — | ≥ 0 | Amount in paisa |
| currency | text | No | Required | — | — | Currency |
| status | text | No | Required | — | — | Collection attempt state |
| verified_at | timestamptz | Yes | NULL | — | — | Verified at |
| collected_at | timestamptz | Yes | NULL | — | — | Collected at |

**Indexes** — Primary key, order_id, unique (provider, reference).

COD uses the order ID as the internal reference and BDT as the currency, so one order has one COD collection. Checkout records the frozen order total with status `pending`. Cancellation changes a pending collection to `void`. The historical backfill leaves verification and collection timestamps empty. All future payment-state writers lock the order before updating collection state.

**On delete / update** — Restrict referenced keys.

### Table: settlements

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| payment_id | uuid | No | Required | FK | Unique | References payments.id |
| reference | text | No | Required | — | — | External or business identifier |
| gross | bigint | No | Required | — | > 0 | Gross in paisa |
| fee | bigint | No | Required | — | ≥ 0 | Fee in paisa |
| net | bigint | No | Required | — | ≥ 0 | Net in paisa |
| settled_at | timestamptz | No | Required | — | — | Settled at |

**Indexes** — Primary key, unique payment_id, settled_at and id for stable history.

**Implemented invariants** — Gross equals fee plus net. Online payments must already be independently verified and paid before operator reconciliation. The immutable external reference may identify a shared payout batch. Collection timestamp, audit and retry result commit with the settlement. COD statement matching remains separate.

**On delete / update** — Restrict referenced keys.

### Table: shipments

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | No | Required | FK | Index | References orders.id |
| carrier | text | No | Required | — | — | Carrier |
| tracking | text | Yes | NULL | — | — | Tracking |
| status | text | No | Required | — | — | Parcel handover and tracking state |
| warehouse_id | uuid | Yes | NULL | FK | Index | Source warehouse; nullable on historical rows |
| handover_reference | text | Yes | NULL | — | — | Staff-verified physical handover evidence |
| dispatched_at | timestamptz | Yes | NULL | — | — | Committed physical handover time |
| provider_state | text | Yes | NULL | — | — | initializing, booked, review or failed; independent booking evidence |
| provider_status | text | Yes | NULL | — | — | Last independently verified courier status |
| provider_checked_at | timestamptz | Yes | NULL | — | — | Server observation time for tracking |
| inspection | jsonb | Yes | NULL | — | — | Inspection |
| delivered_at | timestamptz | Yes | NULL | — | — | Delivered at |
| delivery_reference | text | Yes | NULL | — | — | Staff-verified proof of delivery reference |

**Indexes** — Primary key, order_id, warehouse_id, unique (carrier, tracking).

**Implemented boundary** — Manual plans own explicit warehouse/line quantities, with order-row locking preventing overlapping allocations. Nullable historical fields are preserved; missing evidence never permits inferred dispatch. Pathao sandbox booking/tracking evidence is implemented separately from fulfillment transitions. Review attempts retain their planned quantities until independently reconciled; known failed attempts are cancelled. Carrier void, inspection and delivery finance transitions remain separate.

**On delete / update** — Restrict referenced keys.

### Table: shipment_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Plan line identity |
| shipment_id | uuid | No | Required | FK | Unique with order_line_id | Parcel identity |
| order_line_id | uuid | No | Required | FK | Index | Frozen order-line identity |
| quantity | integer | No | Required | — | > 0 | Planned quantity from the parcel warehouse hold |

**On delete / update** — Restrict referenced keys. Cancelled plans remain for evidence; they stop consuming planning capacity. Actual handover consumes reservations and records cost issues against these quantities.

### Table: shipment_events

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| shipment_id | uuid | No | Required | FK | Index | References shipments.id |
| event_key | text | No | Required | — | Unique | Stable deduplication key |
| status | text | No | Required | — | — | Carrier history state |
| happened_at | timestamptz | No | Required | — | — | Happened at |

**Indexes** — Primary key, shipment_id, unique event_key.

**On delete / update** — Restrict referenced keys.

### Table: returns

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| line_id | uuid | No | Required | FK | Index | References order_lines.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| reason | text | No | Required | — | — | Recorded justification |
| status | text | No | Required | — | — | Requested units and inspection state |
| sellable | integer | Yes | NULL | — | ≥ 0 | Sellable |
| received_at | timestamptz | Yes | NULL | — | — | Received at |

**Indexes** — Primary key, line_id.

**On delete / update** — Restrict referenced keys.

### Table: return_claim_allocations

The `(return_id, shipment_id)` primary key links each claim to the delivered parcel units it consumes. Quantity must be positive. Both foreign keys restrict updates and deletes. The shipment’s verified `delivered_at` determines its return window. The parent order lock serializes allocation across claims.

### Table: return_cost_links

| Column | Type | Constraint | Description |
| --- | --- | --- | --- |
| return_id | uuid | FK | Inspected return claim |
| cost_issue_id | uuid | FK, index | Original sale FIFO issue |
| sellable | integer | Nonnegative | Recovered eligible units assigned to this issue |
| damaged | integer | Nonnegative | Recovered damaged units assigned to this issue |

The primary key is `(return_id, cost_issue_id)`. At least one unit must be linked. The order transaction serializes allocation against earlier linked claims. The return's `cost_link_status` is linked or unavailable after inspection. Older inspections can have no status or links. The replacement exchange's return and shipment references preserve the relationship between original and replacement costs. The return records `inventory_recovered_at` after stock, movements and eligible COGS reversals commit. The original lot cost and receipt evidence carry to the inspection warehouse.

### Table: exchanges

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| return_id | uuid | No | Required | FK | Unique | References returns.id |
| variant_id | uuid | No | Required | FK | Index | References variants.id |
| stock_id | uuid | Yes | NULL | FK | Index | References stock.id |
| shipment_id | uuid | Yes | NULL | FK | Index | References shipments.id |
| status | text | No | Required | — | — | Replacement selection state |

**Indexes** — Primary key, unique return_id, variant_id, stock_id, shipment_id. Stock holds use the unique nullable `reservations.exchange_id`, keeping replacement holds distinct from sale holds while including both in stock.reserved.

**On delete / update** — Restrict referenced keys.

### Table: refunds

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| payment_id | uuid | No | Required | FK | Index | References payments.id |
| return_id | uuid | Yes | NULL | FK | Index | References returns.id |
| amount | bigint | No | Required | — | ≥ 0 | Amount in paisa |
| status | text | No | Required | — | — | Repayment attempt state |
| reference | text | Yes | NULL | — | — | External or business identifier |
| reason | text | No | Required | — | — | Recorded justification |
| merchandise_credit | bigint | No | Required | — | ≥ 0 | Merchandise credit in paisa |
| shipping_credit | bigint | No | Required | — | ≥ 0 | Shipping credit in paisa |
| tax_credit | bigint | No | Required | — | ≥ 0 | Tax credit in paisa |
| completed_at | timestamptz | Yes | NULL | — | — | Completed at |

**Indexes** — Primary key, payment_id, return_id.

**On delete / update** — Restrict referenced keys.

### Table: reviews

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| line_id | uuid | No | Required | FK | Unique | References order_lines.id |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| stars | integer | No | Required | — | 1–5 | Stars |
| body | text | No | Required | — | — | Body |
| status | text | No | Required | — | — | Moderated buyer feedback state |

**Indexes** — Primary key, unique line_id, customer_id.

**On delete / update** — Restrict referenced keys.

### Table: notifications

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| user_id | uuid | Yes | NULL | FK | Index | References users.id |
| destination | text | Yes | NULL | — | — | Destination |
| channel | text | No | Required | — | — | Channel |
| event_key | text | No | Required | — | Unique | Stable deduplication key |
| kind | text | No | Required | — | — | Classification |
| status | text | No | Required | — | — | Message delivery per channel state |
| read_at | timestamptz | Yes | NULL | — | — | Read at |

**Indexes** — Primary key, user_id, unique event_key.

**On delete / update** — Restrict referenced keys. The SMS worker resolves the current phone and channel preference from the customer account at send time.

### Table: visits

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | Index | Creation time |
| visit_key | text | No | Required | — | Unique | Visit key |
| order_id | uuid | Yes | NULL | FK | Unique | References orders.id |

**Indexes** — Primary key, unique visit_key and order_id, reporting index on created_at.

**On delete / update** — Restrict referenced keys.

### Table: settings

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| key | text | No | Required | — | Unique | Key |
| value | jsonb | No | Required | — | — | Typed configuration content |
| public | boolean | No | Required | — | — | Public |

**Indexes** — Primary key, unique key.

**On delete / update** — No outgoing foreign keys.

### Table: audit

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| actor_id | uuid | No | Required | FK | Index | References users.id |
| action | text | No | Required | — | — | Action |
| target | text | No | Required | — | — | Target |
| reason | text | No | Required | — | — | Recorded justification |

**Indexes** — Primary key, actor_id.

**On delete / update** — Restrict referenced keys.

### Table: callbacks

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| provider | text | No | Required | — | — | Provider |
| event_id | text | No | Required | — | — | Event id |
| digest | text | No | Required | — | — | Digest |
| status | text | No | Required | — | — | Verified delivery receipts for external events state |

**Indexes** — Primary key, unique (provider, event_id).

**On delete / update** — No outgoing foreign keys.

### Table: idempotency

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| scope | text | No | Required | — | — | Scope |
| key | text | No | Required | — | — | Key |
| request_hash | text | No | Required | — | — | Request hash |
| result | jsonb | No | Required | — | — | Result |
| expires_at | timestamptz | No | Required | — | — | Expires at |

**Indexes** — Primary key, unique (scope, key).

**On delete / update** — No outgoing foreign keys.

### Table: outbox

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| event_key | text | No | Required | — | Unique | Stable deduplication key |
| kind | text | No | Required | — | — | Classification |
| payload | jsonb | No | Required | — | — | Payload |
| sent_at | timestamptz | Yes | NULL | — | — | Sent at |
| attempts | integer | No | Required | — | — | Attempts |

**Indexes** — Primary key, unique event_key.

**On delete / update** — No outgoing foreign keys.

### Table: stock_lots

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| receipt_line_id | uuid | No | Required | FK | Index | References receipt_lines.id |
| stock_id | uuid | No | Required | FK | Index | References stock.id |
| unit_cost | bigint | No | Required | — | ≥ 0 | Unit cost in paisa |
| sellable_qty | integer | No | Required | — | ≥ 0 | Sellable qty |
| quarantine_qty | integer | No | Required | — | ≥ 0 | Quarantine qty |
| damaged_qty | integer | No | Required | — | ≥ 0 | Damaged qty |
| received_at | timestamptz | No | Required | — | — | Received at |

**Indexes** — Primary key, receipt_line_id, stock_id, unique (receipt_line_id, stock_id).

**On delete / update** — Restrict referenced keys.

### Table: inspections

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| lot_id | uuid | No | Required | FK | Index | References stock_lots.id |
| inspector_id | uuid | No | Required | FK | Index | References users.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| accepted | integer | No | Required | — | ≥ 0 | Accepted |
| rejected | integer | No | Required | — | ≥ 0 | Rejected |
| status | text | No | Required | — | — | Inspected receipt-lot quantities state |
| reason | text | No | Required | — | — | Recorded justification |
| inspected_at | timestamptz | Yes | NULL | — | — | Inspected at |

**Indexes** — Primary key, lot_id, inspector_id.

**On delete / update** — Restrict referenced keys.

### Table: damage_events

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| lot_id | uuid | No | Required | FK | Index | References stock_lots.id |
| order_line_id | uuid | Yes | NULL | FK | Index | References order_lines.id |
| kind | text | No | Required | — | — | Classification |
| quantity | integer | No | Required | — | > 0 | Quantity |
| reason | text | No | Required | — | — | Recorded justification |
| actor_id | uuid | No | Required | FK | Index | References users.id |
| operation_key | text | No | Required | — | Unique | Operation key |
| occurred_at | timestamptz | No | Required | — | — | Occurred at |

**Indexes** — Primary key, lot_id, order_line_id, actor_id, unique operation_key.

**On delete / update** — Restrict referenced keys.

### Table: purchase_returns

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| supplier_id | uuid | No | Required | FK | Index | References suppliers.id |
| reference | text | No | Required | — | Unique | External or business identifier |
| status | text | No | Required | — | — | Supplier return authorization state |
| reason | text | No | Required | — | — | Recorded justification |
| approved_by | uuid | Yes | NULL | FK | Index | References users.id |
| completed_at | timestamptz | Yes | NULL | — | Required on completion | Completed at |
| handover_reference | text | Yes | NULL | — | Required on completion | Verified handover evidence reference |
| completion_reason | text | Yes | NULL | — | Required on completion | Staff reason for physical handover |

**Indexes** — Primary key, supplier_id, unique reference, approved_by.

**On delete / update** — Restrict referenced keys.

### Table: purchase_return_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| purchase_return_id | uuid | No | Required | FK | Index | References purchase_returns.id |
| lot_id | uuid | No | Required | FK | Index | References stock_lots.id |
| condition | text | No | Required | — | — | Condition |
| quantity | integer | No | Required | — | > 0 | Quantity |
| credit | bigint | No | Required | — | ≥ 0 | Credit in paisa |

**Indexes** — Primary key, purchase_return_id, lot_id, unique (purchase_return_id, lot_id, condition).

**On delete / update** — Restrict referenced keys.

### Table: supplier_entries

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| supplier_id | uuid | No | Required | FK | Index | References suppliers.id |
| receipt_id | uuid | Yes | NULL | FK | Index | References receipts.id |
| purchase_return_id | uuid | Yes | NULL | FK | Index | References purchase_returns.id |
| invoice_id | uuid | Yes | NULL | FK | Index | References supplier_invoices.id |
| kind | text | No | Required | — | — | Classification |
| amount | bigint | No | Required | — | ≥ 0 | Amount in paisa |
| reference | text | No | Required | — | — | External or business identifier |
| event_key | text | No | Required | — | Unique | Stable deduplication key |
| occurred_at | timestamptz | No | Required | — | — | Occurred at |
| actor_id | uuid | Yes | NULL | FK | Index | References users.id |
| evidence_ref | text | Yes | NULL | — | Required for payments | Externally verified evidence reference recorded by finance staff |

**Indexes** — Primary key, supplier_id, receipt_id, purchase_return_id, invoice_id, unique event_key, actor_id, unique (supplier_id, kind, reference).

**On delete / update** — Restrict referenced keys.

### Table: supplier_invoices

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| supplier_id | uuid | No | Required | FK | Index | References suppliers.id |
| reference | text | No | Required | — | — | External or business identifier |
| total | bigint | No | Required | — | ≥ 0 | Total in paisa |
| status | text | No | Required | — | — | Supplier invoice verification against receipts state |
| invoiced_at | timestamptz | No | Required | — | — | Invoiced at |

**Indexes** — Primary key, supplier_id, unique (supplier_id, reference).

**On delete / update** — Restrict referenced keys.

### Table: supplier_invoice_receipts

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| invoice_id | uuid | No | Required | FK | Index | References supplier_invoices.id |
| receipt_id | uuid | No | Required | FK | Unique | References receipts.id |
| amount | bigint | No | Required | — | ≥ 0 | Amount in paisa |

**Indexes** — Primary key, invoice_id, unique receipt_id.

**On delete / update** — Restrict referenced keys.

### Table: supplier_payment_allocations

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| payment_entry_id | uuid | No | Required | FK | Index | References supplier_entries.id |
| receipt_entry_id | uuid | No | Required | FK | Index | References supplier_entries.id |
| amount | bigint | No | Required | — | > 0 | Allocated amount in paisa |

**Indexes** — Primary key, payment_entry_id, receipt_entry_id, unique (payment_entry_id, receipt_entry_id).

**On delete / update** — Restrict referenced keys.

### Table: cost_issues

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| lot_id | uuid | No | Required | FK | Index | References stock_lots.id |
| order_line_id | uuid | No | Required | FK | Index | References order_lines.id |
| shipment_id | uuid | No | Required | FK | Index | References shipments.id |
| quantity | integer | No | Required | — | > 0 | Quantity |
| unit_cost | bigint | No | Required | — | ≥ 0 | Unit cost in paisa |
| role | text | No | Required | — | — | Role |
| operation_key | text | No | Required | — | Unique | Operation key |

**Indexes** — Primary key, lot_id, order_line_id, shipment_id, unique operation_key.

**On delete / update** — Restrict referenced keys.

### Table: cost_recoveries

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| issue_id | uuid | No | Required | FK | Index | References cost_issues.id |
| return_id | uuid | Yes | NULL | FK | Index | References returns.id |
| shipment_id | uuid | No | Required | FK | Index | References shipments.id |
| kind | text | No | Required | — | — | Classification |
| quantity | integer | No | Required | — | > 0 | Quantity |
| operation_key | text | No | Required | — | Unique | Operation key |

**Indexes** — Primary key, issue_id, return_id, shipment_id, unique operation_key.

**On delete / update** — Restrict referenced keys.

### Table: financial_events

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | Yes | NULL | FK | Index | References orders.id |
| order_line_id | uuid | Yes | NULL | FK | Index | References order_lines.id |
| cost_issue_id | uuid | Yes | NULL | FK | Index | References cost_issues.id |
| cost_recovery_id | uuid | Yes | NULL | FK | Index | References cost_recoveries.id |
| refund_id | uuid | Yes | NULL | FK | Index | References refunds.id |
| expense_id | uuid | Yes | NULL | FK | Index | References expenses.id |
| damage_id | uuid | Yes | NULL | FK | Index | References damage_events.id |
| settlement_id | uuid | Yes | NULL | FK | Index | References settlements.id |
| cod_line_id | uuid | Yes | NULL | FK | Index | References cod_batch_lines.id |
| kind | text | No | Required | — | — | Classification |
| amount | bigint | No | Required | — | ≥ 0 | Amount in paisa |
| direction | text | No | Required | — | — | Direction |
| event_key | text | No | Required | — | Unique | Stable deduplication key |
| recognized_at | timestamptz | No | Required | — | — | Recognized at |

**Indexes** — Primary key, order_id, order_line_id, cost_issue_id, cost_recovery_id, refund_id, expense_id, damage_id, settlement_id, cod_line_id, unique event_key.

**On delete / update** — Restrict referenced keys.

### Table: expense_categories

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Display name |
| normalized_name | text | No | Required | — | Unique | Normalized category name |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key and unique normalized_name.

**On delete / update** — No outgoing foreign keys.

### Table: expenses

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| category_id | uuid | No | Required | FK | Index | References expense_categories.id |
| amount | bigint | No | Required | — | > 0 | Amount in paisa |
| description | text | No | Required | — | — | Description |
| reference | text | No | Required | — | — | External or business identifier |
| status | text | No | Required | — | — | Expense entry or correction state |
| incurred_at | timestamptz | No | Required | — | — | Incurred at |
| posted_at | timestamptz | Yes | NULL | — | — | Posted at |
| actor_id | uuid | No | Required | FK | Index | References users.id |
| corrected_from_id | uuid | Yes | NULL | FK | Unique | Identifies the reversed expense being corrected |

**Indexes** — Primary key, category_id, actor_id, (incurred_at, id) and unique corrected_from_id.

**On delete / update** — Restrict referenced keys.

### Table: cod_batches

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| carrier | text | No | Required | — | — | Carrier |
| reference | text | No | Required | — | — | External or business identifier |
| gross | bigint | No | Required | — | ≥ 0 | Gross in paisa |
| fee | bigint | No | Required | — | ≥ 0 | Fee in paisa |
| net | bigint | No | Required | — | ≥ 0 | Net in paisa |
| statement_date | timestamptz | No | Required | — | — | Statement date |
| status | text | No | Required | — | — | Courier settlement statement state. Intake creates pending. |
| last_reconciled_at | timestamptz | Yes | NULL | — | — | Time of the most recent manual or scheduled attempt |
| next_reconcile_at | timestamptz | Yes | now() | — | Index | Next eligible scheduled attempt, cleared after closure or exhaustion |
| scheduled_attempts | integer | No | 0 | — | — | Number of committed scheduled attempts |

**Indexes** — Primary key, unique (carrier, reference), (statement_date, id), (next_reconcile_at, id).

**On delete / update** — No outgoing foreign keys.

### Table: cod_batch_lines

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| batch_id | uuid | No | Required | FK | Index | References cod_batches.id |
| shipment_id | uuid | Yes | NULL | FK | Index | References shipments.id |
| payment_id | uuid | Yes | NULL | FK | Unique | References payments.id |
| tracking | text | No | Required | — | — | Tracking |
| gross | bigint | No | Required | — | ≥ 0 | Gross in paisa |
| fee | bigint | No | Required | — | ≥ 0 | Fee in paisa |
| net | bigint | No | Required | — | ≥ 0 | Net in paisa |
| status | text | No | Required | — | — | Settlement match state. Intake creates unmatched. |
| match_reason | text | Yes | NULL | — | — | Reason the last attempt left an unresolved line unmatched |
| matched_at | timestamptz | Yes | NULL | — | — | Matched at |

**Indexes** — Primary key, shipment_id, unique payment_id, unique (batch_id, tracking). The unique index also supports batch lookups.

**On delete / update** — Restrict referenced keys.

### Table: abandoned_carts

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| cart_id | uuid | No | Required | FK | Index | References carts.id |
| activity_at | timestamptz | No | Required | — | Unique with cart_id | Activity timestamp identifying one inactivity episode |
| status | text | No | Required | — | — | Recoverable cart lifecycle state |
| reminder_state | text | No | not_queued | — | — | Reminder processing state; sending is a later task |
| detected_at | timestamptz | No | Required | — | — | Detected at |
| recovery_digest | text | Yes | NULL | — | Unique | Recovery digest |
| expires_at | timestamptz | Yes | NULL | — | — | Expires at |
| reminded_at | timestamptz | Yes | NULL | — | — | Reminded at |
| recovered_at | timestamptz | Yes | NULL | — | — | Recovered at |

**Indexes** — Primary key, unique (cart_id, activity_at), unique recovery_digest, status/detected_at/id. Carts also index status/last_activity_at/id for bounded detection.

**Implemented behavior** — Detection locks eligible open, nonempty and unconverted carts and records each inactivity period once. Expired guest ownership is ineligible. Cart mutation, merge and checkout close prior detected episodes in their existing transaction. The optional worker handles at most 25 new episodes and 25 expired guest carts per poll; it never reserves stock or emits recovery messages.

**On delete / update** — Restrict referenced keys.

### Table: support_tickets

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| order_id | uuid | Yes | NULL | FK | Index | References orders.id |
| subject | text | No | Required | — | — | Subject |
| status | text | No | Required | — | — | Customer service conversation state |
| assigned_to | uuid | Yes | NULL | FK | Index | References users.id |
| closed_at | timestamptz | Yes | NULL | — | — | Closed at |

**Indexes** — Primary key, customer_id, order_id, assigned_to.

**On delete / update** — Restrict referenced keys.

### Table: support_messages

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| ticket_id | uuid | No | Required | FK | Index | References support_tickets.id |
| author_id | uuid | No | Required | FK | Index | References users.id |
| body | text | No | Required | — | — | Body |

**Indexes** — Primary key, ticket_id, author_id.

**On delete / update** — Restrict referenced keys.

### Table: risk_rules

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| name | text | No | Required | — | — | Name |
| version | integer | No | Required | — | — | Version |
| conditions | jsonb | No | Required | — | — | Conditions |
| active | boolean | No | Required | — | — | Active |

**Indexes** — Primary key, unique (name, version), and at most one active version per name via a partial unique index. Conditions remain immutable; activation changes do not rewrite historical assessments.

**On delete / update** — No outgoing foreign keys.

### Table: risk_reviews

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| order_id | uuid | No | Required | FK | Index | References orders.id |
| status | text | No | Required | — | — | Order assessment and clearance decision state |
| hits | jsonb | No | Required | — | — | Hits |
| reviewer_id | uuid | Yes | NULL | FK | Index | References users.id |
| reason | text | No | Required | — | — | Recorded justification |
| reviewed_at | timestamptz | Yes | NULL | — | — | Reviewed at |

**Indexes** — Primary key, order_id, reviewer_id.

**On delete / update** — Restrict referenced keys.

### Table: consent_events

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| sequence | bigint | No | Database sequence | — | Unique | Latest decision ordering |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| purpose | text | No | Required | — | — | Purpose |
| policy_version | text | No | Required | FK | Index | References privacy_policy_versions.version |
| granted | boolean | No | Required | — | — | Granted |
| source | text | No | Required | — | — | Source |
| recorded_at | timestamptz | No | Required | — | — | Recorded at |

**Indexes** — Primary key, unique sequence, (customer_id, purpose, policy_version, sequence).

**On delete / update** — Restrict referenced keys.

### Table: privacy_policy_versions

Stores each published version, a content digest and its publication timestamp. A published version is immutable. The published `privacy-policy` setting determines the current version.

### Table: data_requests

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| customer_id | uuid | No | Required | FK | Index | References customers.id |
| kind | text | No | Required | — | — | Classification |
| status | text | No | Required | — | — | Verified customer privacy request state |
| reason | text | No | Required | — | — | Recorded justification |
| reviewer_id | uuid | Yes | NULL | FK | Index | References users.id |
| resolved_at | timestamptz | Yes | NULL | — | — | Resolved at |
| request_key | text | No | Required | — | Unique per customer | Intake replay key |
| resolve_key | text | Yes | NULL | — | — | Staff resolution replay key |

**Indexes** — Primary key, customer and intake key, reviewer, and a partial unique index on customer and kind for pending or processing requests. Export data is projected at download time.

**On delete / update** — Restrict referenced keys.

### Table: backup_runs

| Column | Type | Null | Default | Key | Constraint / Index | Description |
| --- | --- | --- | --- | --- | --- | --- |
| id | uuid | No | App | PK | Unique | Record identity |
| created_at | timestamptz | No | now() | — | — | Creation time |
| kind | text | No | Required | — | — | Classification |
| reference | text | No | Required | — | — | External or business identifier |
| status | text | No | Required | — | — | Restricted operational backup or restore drill metadata state |
| artifact_key | text | Yes | NULL | — | — | Artifact key |
| checksum | text | Yes | NULL | — | — | Checksum |
| started_at | timestamptz | No | Required | — | — | Started at |
| completed_at | timestamptz | Yes | NULL | — | — | Completed at |
| verified_at | timestamptz | Yes | NULL | — | — | Verified at |
| result | jsonb | Yes | NULL | — | — | Result |

**Indexes** — Primary key.

**On delete / update** — No outgoing foreign keys.

## 5. Relationships

| Parent | Child | Cardinality | On delete |
| --- | --- | --- | --- |
| users | user_roles.user_id | 1 → 0..* | Restrict |
| roles | user_roles.role_id | 1 → 0..* | Restrict |
| roles | role_permissions.role_id | 1 → 0..* | Restrict |
| permissions | role_permissions.permission_id | 1 → 0..* | Restrict |
| users | sessions.user_id | 1 → 0..* | Restrict |
| users | tokens.user_id | 1 → 0..* | Restrict |
| users | customers.user_id | 1 → 0..1 | Restrict |
| locations | locations.parent_id | 0..1 → 0..* | Restrict |
| customers | addresses.customer_id | 1 → 0..* | Restrict |
| locations | addresses.location_id | 1 → 0..* | Restrict |
| categories | categories.parent_id | 0..1 → 0..* | Restrict |
| size_guides | products.size_guide_id | 0..1 → 0..* | Restrict |
| products | product_categories.product_id | 1 → 0..* | Restrict |
| categories | product_categories.category_id | 1 → 0..* | Restrict |
| products | product_media.product_id | 1 → 0..* | Restrict |
| media | product_media.media_id | 1 → 0..* | Restrict |
| products | variants.product_id | 1 → 0..* | Restrict |
| collections | collection_items.collection_id | 1 → 0..* | Restrict |
| products | collection_items.product_id | 1 → 0..* | Restrict |
| media | banners.media_id | 1 → 0..* | Restrict |
| lookbooks | looks.lookbook_id | 1 → 0..* | Restrict |
| media | looks.media_id | 1 → 0..* | Restrict |
| products | looks.product_id | 1 → 0..* | Restrict |
| suppliers | purchases.supplier_id | 1 → 0..* | Restrict |
| purchases | purchase_lines.purchase_id | 1 → 0..* | Restrict |
| variants | purchase_lines.variant_id | 1 → 0..* | Restrict |
| purchases | receipts.purchase_id | 1 → 0..* | Restrict |
| warehouses | receipts.warehouse_id | 1 → 0..* | Restrict |
| users | receipts.staff_id | 1 → 0..* | Restrict |
| receipts | receipt_lines.receipt_id | 1 → 0..* | Restrict |
| purchase_lines | receipt_lines.line_id | 1 → 0..* | Restrict |
| warehouses | stock.warehouse_id | 1 → 0..* | Restrict |
| variants | stock.variant_id | 1 → 0..* | Restrict |
| stock | movements.stock_id | 1 → 0..* | Restrict |
| users | movements.staff_id | 0..1 → 0..* | Restrict |
| receipt_lines | movements.receipt_line_id | 0..1 → 0..* | Restrict |
| order_lines | movements.order_line_id | 0..1 → 0..* | Restrict |
| stock_lots | movements.lot_id | 0..1 → 0..* | Restrict |
| variants | prices.variant_id | 1 → 0..1 | Restrict |
| customers | carts.customer_id | 0..1 → 0..* | Restrict |
| carts | cart_lines.cart_id | 1 → 0..* | Restrict |
| variants | cart_lines.variant_id | 1 → 0..* | Restrict |
| customers | wishlist.customer_id | 1 → 0..* | Restrict |
| products | wishlist.product_id | 1 → 0..* | Restrict |
| zones | zone_locations.zone_id | 1 → 0..* | Restrict |
| locations | zone_locations.location_id | 1 → 0..1 | Restrict |
| zones | shipping_methods.zone_id | 1 → 0..* | Restrict |
| carts | quotes.cart_id | 1 → 0..* | Restrict |
| shipping_methods | quotes.method_id | 1 → 0..* | Restrict |
| coupons | quotes.coupon_id | 0..1 → 0..* | Restrict |
| quotes | orders.quote_id | 1 → 0..1 | Restrict |
| customers | orders.customer_id | 0..1 → 0..* | Restrict |
| orders | order_lines.order_id | 1 → 0..* | Restrict |
| variants | order_lines.variant_id | 1 → 0..* | Restrict |
| orders | order_events.order_id | 1 → 0..* | Restrict |
| users | order_events.actor_id | 0..1 → 0..* | Restrict |
| order_lines | reservations.line_id | 1 → 0..* | Restrict |
| stock | reservations.stock_id | 1 → 0..* | Restrict |
| exchanges | reservations.exchange_id | 0..1 → 0..* | Restrict |
| coupons | redemptions.coupon_id | 1 → 0..* | Restrict |
| orders | redemptions.order_id | 1 → 0..1 | Restrict |
| orders | payments.order_id | 1 → 0..* | Restrict |
| payments | settlements.payment_id | 1 → 0..1 | Restrict |
| orders | shipments.order_id | 1 → 0..* | Restrict |
| shipments | shipment_lines.shipment_id | 1 → 0..* | Restrict |
| order_lines | shipment_lines.order_line_id | 1 → 0..* | Restrict |
| shipments | shipment_events.shipment_id | 1 → 0..* | Restrict |
| order_lines | returns.line_id | 1 → 0..* | Restrict |
| returns | exchanges.return_id | 1 → 0..1 | Restrict |
| variants | exchanges.variant_id | 1 → 0..* | Restrict |
| stock | exchanges.stock_id | 0..1 → 0..* | Restrict |
| shipments | exchanges.shipment_id | 0..1 → 0..* | Restrict |
| payments | refunds.payment_id | 1 → 0..* | Restrict |
| returns | refunds.return_id | 0..1 → 0..* | Restrict |
| order_lines | reviews.line_id | 1 → 0..1 | Restrict |
| customers | reviews.customer_id | 1 → 0..* | Restrict |
| users | notifications.user_id | 0..1 → 0..* | Restrict |
| orders | visits.order_id | 0..1 → 0..* | Restrict |
| users | audit.actor_id | 1 → 0..* | Restrict |
| receipt_lines | stock_lots.receipt_line_id | 1 → 0..* | Restrict |
| stock | stock_lots.stock_id | 1 → 0..* | Restrict |
| stock_lots | inspections.lot_id | 1 → 0..* | Restrict |
| users | inspections.inspector_id | 1 → 0..* | Restrict |
| stock_lots | damage_events.lot_id | 1 → 0..* | Restrict |
| order_lines | damage_events.order_line_id | 0..1 → 0..* | Restrict |
| users | damage_events.actor_id | 1 → 0..* | Restrict |
| suppliers | purchase_returns.supplier_id | 1 → 0..* | Restrict |
| users | purchase_returns.approved_by | 0..1 → 0..* | Restrict |
| purchase_returns | purchase_return_lines.purchase_return_id | 1 → 0..* | Restrict |
| stock_lots | purchase_return_lines.lot_id | 1 → 0..* | Restrict |
| suppliers | supplier_entries.supplier_id | 1 → 0..* | Restrict |
| receipts | supplier_entries.receipt_id | 0..1 → 0..* | Restrict |
| purchase_returns | supplier_entries.purchase_return_id | 0..1 → 0..* | Restrict |
| supplier_invoices | supplier_entries.invoice_id | 0..1 → 0..* | Restrict |
| users | supplier_entries.actor_id | 0..1 → 0..* | Restrict |
| suppliers | supplier_invoices.supplier_id | 1 → 0..* | Restrict |
| supplier_invoices | supplier_invoice_receipts.invoice_id | 1 → 0..* | Restrict |
| receipts | supplier_invoice_receipts.receipt_id | 1 → 0..1 | Restrict |
| supplier_entries | supplier_payment_allocations.payment_entry_id | 1 → 0..* | Restrict |
| supplier_entries | supplier_payment_allocations.receipt_entry_id | 1 → 0..* | Restrict |
| stock_lots | cost_issues.lot_id | 1 → 0..* | Restrict |
| order_lines | cost_issues.order_line_id | 1 → 0..* | Restrict |
| shipments | cost_issues.shipment_id | 1 → 0..* | Restrict |
| cost_issues | cost_recoveries.issue_id | 1 → 0..* | Restrict |
| returns | cost_recoveries.return_id | 0..1 → 0..* | Restrict |
| shipments | cost_recoveries.shipment_id | 1 → 0..* | Restrict |
| orders | financial_events.order_id | 0..1 → 0..* | Restrict |
| order_lines | financial_events.order_line_id | 0..1 → 0..* | Restrict |
| cost_issues | financial_events.cost_issue_id | 0..1 → 0..* | Restrict |
| cost_recoveries | financial_events.cost_recovery_id | 0..1 → 0..* | Restrict |
| refunds | financial_events.refund_id | 0..1 → 0..* | Restrict |
| expenses | financial_events.expense_id | 0..1 → 0..* | Restrict |
| damage_events | financial_events.damage_id | 0..1 → 0..* | Restrict |
| settlements | financial_events.settlement_id | 0..1 → 0..* | Restrict |
| cod_batch_lines | financial_events.cod_line_id | 0..1 → 0..* | Restrict |
| expense_categories | expenses.category_id | 1 → 0..* | Restrict |
| users | expenses.actor_id | 1 → 0..* | Restrict |
| expenses | expenses.reverses_id | 0..1 → 0..* | Restrict |
| expenses | expenses.corrected_from_id | 0..1 → 0..* | Restrict |
| cod_batches | cod_batch_lines.batch_id | 1 → 0..* | Restrict |
| shipments | cod_batch_lines.shipment_id | 0..1 → 0..* | Restrict |
| payments | cod_batch_lines.payment_id | 0..1 → 0..* | Restrict |
| carts | abandoned_carts.cart_id | 1 → 0..* | Restrict |
| customers | support_tickets.customer_id | 1 → 0..* | Restrict |
| orders | support_tickets.order_id | 0..1 → 0..* | Restrict |
| users | support_tickets.assigned_to | 0..1 → 0..* | Restrict |
| support_tickets | support_messages.ticket_id | 1 → 0..* | Restrict |
| users | support_messages.author_id | 1 → 0..* | Restrict |
| orders | risk_reviews.order_id | 1 → 0..* | Restrict |
| users | risk_reviews.reviewer_id | 0..1 → 0..* | Restrict |
| customers | consent_events.customer_id | 1 → 0..* | Restrict |
| customers | data_requests.customer_id | 1 → 0..* | Restrict |
| users | data_requests.reviewer_id | 0..1 → 0..* | Restrict |

## 6. Snapshot & History Rules

| Data | Snapshot location | Reason |
| --- | --- | --- |
| Unit price and quantity | order_lines | Reproduce the original charge |
| Original purchase cost and issue quantity | stock_lots and cost_issues | Keep historical COGS stable after new purchase prices |
| Supplier invoice and receipt cost | supplier_entries and receipt_lines | Explain outstanding and credits |
| Risk rule versions and hits | risk_reviews.hits | Preserve review evidence |
| Name, SKU and options | order_lines | Identify a returned garment after edits |
| Recipient and destination | orders.address | Preserve delivery instructions |
| Discount and tax | order_lines and orders | Cap partial refunds |
| Delivery charge | orders.shipping | Prevent repricing on zone changes |

## 7. Inventory Rules

Available = on_hand − reserved. In Extended, on_hand contains sellable units only, and sum(stock_lots.sellable_qty) equals on_hand. Quarantine and damaged units remain separately counted. Lock stock and lot rows in stable ID order. Reject the whole order if any line fails. Reserve on submission, clear the deadline on confirmation and release once on cancellation or expiry. Handover reduces both counters together. Receive purchases into quarantine. Release accepted units to sellable stock and rejected units to damaged stock. Inspect returned parcels and garments before restoring sellable units. Supplier returns claim units at approval. Include approved sellable return claims in stock.reserved. Calculate eligible damaged or quarantine units after subtracting approved claims and pending inspections. Cancel releases the claim. Completion removes both the counted quantity and any associated sellable hold. No reservation or inspection may spend an approved supplier return claim.

 Cost lot quantities cannot go negative. Write movements in the same transaction. A transfer uses paired keys under one transfer reference and carries original cost and receipt identity. Positive corrections require an existing receipt lot and verified count evidence; unrecorded purchases must be received through procurement. Select FIFO sellable lots by received_at and stable ID under the same lock as dispatch. Supplier return, transfer and adjustment may only use free units. The sum of active customer holds (including replacements) and approved sellable supplier return claims equals stock.reserved. Downward adjustments cannot consume reserved units. Exchange holds reference both the original line and exchange record and reserve the replacement stock. Permit only one active replacement per claimed return quantity.

## 8. Business Rules & Constraints

| Rule | Enforced by (DB / App) |
| --- | --- |
| Normalized email and SKU are unique | App normalizes, DB unique keys |
| Nonnegative stock and reserved ≤ on_hand | DB checks and guarded updates |
| Positive quantities and nonnegative prices | DB checks |
| One default per customer and address type | DB partial unique index where is_default |
| Guest baskets issue proof on the first write | App binds cookie to hashed server record |
| Staff suspension and customer active flag | App maps account access to users.status |
| One active cart per owner | DB exclusive customer or guest and partial unique indexes |
| Receipt matches purchase and outstanding count | App locks purchase lines before receipt |
| Order total = subtotal − discounts + tax + shipping | DB checks total, app sums lines and snapshots |
| Unique provider transaction and callback | DB compound keys, app verifies source |
| One accepted payment per order | DB partial unique for paid, app isolates surplus receipts |
| Refunds and returned units cannot exceed captured value or delivered count | App locks payment and order lines including pending claims |
| One pending receipt liability per owned receipt | The same transaction posts the receipt, its quarantine lot and the supplier entry with a unique event key |
| Inspection accepted plus rejected equals inspected quantity | DB checks and app locks remaining quarantine |
| Stock lot count agrees with sellable stock | App transaction across lot and balance rows |
| COD settlement gross = net + fees, matched payment unique | DB amount check and partial unique payment ID for matched lines |
| Refund components equal verified amount | App validates locked line snapshots and captured balance |
| Recovery link single-use and consent current | App consumes digest transactionally and checks latest consent |
| Posted expenses and financial events immutable | App restricts edits to reversals, DB unique event keys |
| Supplier credit does not delete prior payment | App records compensating entry and exposes negative balance as credit |
| Risk clearance required before packing or dispatch | App checks separate risk state in transaction |
| Variant choices must exist and form one SKU per product | App checks attribute choices, DB compound unique |
| Each cycle-free location path must resolve to an eligible zone | App validates parent chain and active coverage |

### Cost, liabilities and profit

The proposed operational cost policy is documented in [ADR-0003](adr/0003-cost-recognition.md). Use the original receipt lot unit cost in paisa. A transfer preserves provenance and changes no revenue or COGS. During handover the FIFO posting service uses the shipment’s reserved order lines, consumes their stock holds and records immutable cost issues with quantity, unit cost and parcel. A retry of the same handover returns the recorded issues. T-082 connects the Manual dispatch HTTP workflow to this service using the same transaction client, with per-warehouse parcel plans and partial handover tracking. For an undelivered parcel, treat issued cost as in-transit inventory until verified delivery or physical return. On delivery recognize merchandise net of discounts, earned shipping charge excluding tax, and COGS from issued units. A size replacement earns no second merchandise revenue. Its delivered cost is an additional COGS posting. On receipt of returned units, map recovered quantities to original cost issues. Restore their carrying cost to the original receipt lot at the receiving site. Reverse previously recognized COGS for physically recovered units, including damaged units quarantined for disposition. Returned damaged stock stays separate at historical cost until disposal. Disposal removes cost and posts stock loss once. A credit without physical receipt does not reverse COGS. An RTO received before delivery returns cost from in-transit inventory without a COGS reversal. A lost undelivered parcel is written off only after verified loss; no revenue is recognized. Affected paid orders enter refund review. A flagged paid order retains its hold while staff review it; the scheduler alerts on overdue risk reviews rather than silently dispatching or returning stock.

A completed supplier return posts at most one credit per return and original receipt. Supplier obligation arises from owned counted receipt units at frozen purchase cost, including quarantined and defective units. Invoice matching links evidence to those obligations without creating a second liability. Payment and completed supplier-return credits reduce the supplier balance; negative balance is supplier credit. A payment allocation cannot exceed the original receipt obligation less previously applied payments and supplier credits. Rejected receipts that never enter ownership require no liability.

Operational finance events distinguish revenue, refund credits, COGS, COGS reversals, expenses, expense reversals, stock loss and settlement fees. Persist unsigned amount, kind and direction, plus unique source event key. Sum recognized postings by Asia/Dhaka calendar period. Refund merchandise and shipping components reduce earned revenue only up to the amounts previously recognized; tax is excluded from revenue. Refunds of unearned advances affect collections without creating negative sales revenue. Gross profit = net earned revenue − net COGS. Operating profit = gross profit − operating expenses − settlement fees − stock losses. Provider and courier fees post once from verified settlements as `settlement_fee` debits. Online settlements use the settlement timestamp, and matched COD lines use their statement day in Asia/Dhaka. Event keys are `settlement:{id}:fee` and `cod-batch-line:{id}:fee`. Eligible historical evidence is backfilled by migration. Inventory cost valuation is remaining owned stock by condition and location plus undelivered issued costs, excluding disposed and supplier-returned units. It is a proposed internal costing metric, not a statutory inventory valuation or tax report.

Illustrative example: receive 10 shirts at BDT 300 each, inspect 8 sellable and 2 damaged. Initial owned inventory and supplier obligation are BDT 3,000. Return one damaged unit to supplier for BDT 300: obligation becomes BDT 2,700 before payment. Dispose the other damaged unit: recognize BDT 300 loss. Deliver two sellable shirts for BDT 500 each: earned merchandise revenue BDT 1,000, COGS BDT 600. Record BDT 200 unrelated expense and BDT 50 verified courier fees: operating profit = 1,000 − 600 − 300 − 200 − 50 = negative BDT 150. Remaining owned stock = 6 × BDT 300 = BDT 1,800. A subsequent sellable return and BDT 500 merchandise refund restores BDT 300 inventory, reverses BDT 300 COGS and reduces earned revenue by BDT 500. Each event is recognized in its own posting period.

## 9. Migration & Seed

Place `visits` in `apps/api/prisma/models/analytics.prisma`. Place `backup_runs` in `apps/api/prisma/models/backup.prisma`. Keep `stock_lots` in `inventory.prisma`, financial events and cost issues in `finance.prisma`, and invoice and receipt associations in `supplier-payable.prisma`. Each file is a scaffold target until its schema is implemented. Existing domain model files can contain multiple related tables.

Use Prisma Migrate. Review generated SQL and add partial indexes and checks explicitly. Seed permissions, roles and validated location codes. Keep synthetic orders and staff fixtures local. Seed expense categories, risk rule versions disabled by default and privacy policy versions only after approval. Rehearse on a restored copy, deploy additive migrations first and delay destructive changes until rollback is safe. Restore into isolation before replaying verified external events.

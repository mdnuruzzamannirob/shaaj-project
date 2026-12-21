# 08. System Architecture

| Field | Value |
| --- | --- |
| Document ID | DOC-08 |
| Phase | Design |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-21 |

## 1. Context Diagram

```mermaid
flowchart TD
 Customer --> Web[Next.js store]
 Staff --> Admin[React admin]
 Web --> API[Express API]
 Admin --> API
 API --> DB[(PostgreSQL)]
 API --> Redis[(Redis)]
 DB --> Outbox[Outbox relay]
 DB --> Backup[Restricted backup and restore tooling]
 Backup --> Archive[Encrypted backup store]
 Outbox --> Queue[BullMQ]
 Queue --> Worker[Worker]
 Queue --> Redis
 API <--> Payments[bKash and SSLCommerz]
 API <--> Delivery[Pathao Steadfast REDX]
 API --> Storage[S3 or R2]
 Worker --> Messages[SMTP and Twilio]
 Web --> Sentry
 Admin --> Sentry
```

## 2. Components

| Component | Responsibility | Tech | Hosted on |
| --- | --- | --- | --- |
| Store | Localized catalog and checkout | Next.js | Node container |
| Admin | Restricted business operations | React and Vite | Static host |
| API | One modular monolith for access, pricing and orders | Express.js on Node.js | Node container |
| Worker and relay | Expire unpaid stock holds and optionally detect inactive nonempty carts from PostgreSQL. Committed work retries, COD reconciliation, authorized reminders and retention jobs are planned. | Database-backed hold polling; BullMQ is planned for queued jobs | API codebase, worker process |
| Database | Durable records, outbox and deduplication | PostgreSQL | Private DB service |
| Cache and queues | Ephemeral catalog reads and work delivery | Redis | Private cache service |
| External adapters | Payments, couriers, images, messages and error monitoring | DOC-04 providers | Provider networks |
| Backup and restore | Capture and verify encrypted backups in isolation | PostgreSQL tooling and protected storage | Restricted operator environment |

**Request processing**

Express route and middleware → Zod request validation → controller → service → repository or provider adapter → centralized error middleware.

Business services, repositories, transactions and integration contracts remain shared design boundaries. Readiness uses application health endpoints backed by PostgreSQL and Redis checks.

The app composes middleware in `apps/api/src/app.ts`. The route composition files mount domain routers and the staff preflight handler. Controllers translate HTTP input and output. Services coordinate business operations such as quote validation, order placement and catalog mutation. Repositories perform the underlying reads and writes inside the caller's transaction when required.

## 3. Key Sequence Diagrams

### Login

```mermaid
sequenceDiagram
 participant Browser
 participant API
 participant DB
 Browser->>API: Submit credentials
 API->>DB: Load active identity and grants
 alt Valid proof
 API->>DB: Save hashed refresh proof
 API-->>Browser: Set HttpOnly cookies
 else Rejected
 API-->>Browser: Generic authentication error
 end
```

### Checkout & payment

```mermaid
sequenceDiagram
 participant Buyer
 participant API
 participant DB
 participant Gateway
 Buyer->>API: Submit quote and retry key
 API->>DB: Reprice and atomically place order with hold
 alt Online
 API-->>Buyer: Awaiting payment
 Buyer->>API: Initialize payment
 API->>Gateway: Start attempt for stored amount
 Gateway-->>Buyer: Hosted checkout
 Gateway->>API: Notify transaction
 API->>Gateway: Verify independently
 API->>DB: Confirm once or flag late funds
 else COD
 API-->>Buyer: Confirmed with collection due
 end
 Buyer->>API: Read authoritative status
```

### Admin product update

```mermaid
sequenceDiagram
 participant Editor
 participant API
 participant DB
 participant Worker
 Editor->>API: Submit authorized catalog edit
 API->>DB: Validate SKU and commit change with audit and event
 API-->>Editor: Saved product ID
 Worker->>DB: Claim committed event
 Worker->>Worker: Invalidate affected catalog entries
```

## 4. Data Flow Notes

The API calculates line totals from persisted prices. Receipt confirmation creates a payable event and quarantined lot. Inspection releases eligible stock. At dispatch the allocation service records actual FIFO costs for the shipped SKU; verified delivery records operational revenue and COGS. Payment and settlement events establish collection and fees independently. Subtract eligible discounts, add tax and shipping once, then freeze the quote on submission. For example, two units at 50,000 paisa less 5,000 plus 2,000 tax and 6,000 shipping total 103,000 paisa. The rates are illustrative. Allocate rounding remainders deterministically by line ID. Lock the order before accepting a verified payment or expiring the hold. Carrier events advance fulfillment independently. Risk review clears a separate dispatch gate. A recovery reminder rechecks consent at send time. Monitor anonymous inactive carts without sending reminders unless verified customer ownership and consent are established. Finance and stock updates use committed event keys; reports derive from posted records rather than mutable balances.

## 5. Environments

| Env | Frontend URL | API URL | DB | Gateway mode |
| --- | --- | --- | --- | --- |
| Local | localhost:3000 and localhost:5173 | localhost:4000/api/v1 | Local only | Stub or sandbox |
| Staging | Private test origins pending | Test origin pending | Isolated fixtures | Sandbox |
| Production | Store and admin domains pending | Live origin pending | Private live database | Approved methods only |

## 6. Cross-cutting Concerns

| Concern | Approach |
| --- | --- |
| Logging | Correlate request, order and provider references in redacted Pino entries |
| Error tracking | Filter personal data before Sentry capture |
| Configuration / secrets | Validate server configuration at startup |
| Caching | Cache published catalog data only. Recheck stock and price at checkout |
| Background jobs | Replay outbox, expiry, COD reconciliation, cart recovery, retention and backup verification. Deduplicate by event and recipient |
| Backup | Restore into isolation and reconcile receipts, financial events, inventory and external effects before reopening |

## 7. Limitations & Future Scaling

A shared database makes hot-SKU contention possible. Measure lock waits, slow queries and queue age before increasing worker counts. A Redis outage delays notifications. Retain committed events until delivery can resume.

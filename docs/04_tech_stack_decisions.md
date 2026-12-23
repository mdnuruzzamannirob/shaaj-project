# 04. Tech Stack & Decision Log

| Field        | Value      |
| ------------ | ---------- |
| Document ID  | DOC-04     |
| Phase        | Planning   |
| Owner        | Nirob      |
| Status       | Draft      |
| Version      | 1.0        |
| Created      | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Stack Summary

Version pins and framework-specific adapters are pending a working installation. The approved business stack, database, frontend libraries and external providers are unchanged. Extended uses the approved shared stack. FIFO cost and earned revenue timing are proposed project policies, recorded in ADR-0003. Record the runtime in `.node-version` and dependencies in the workspace lockfile. Provider contracts are versioned separately.

| Layer            | Choice                                                                                                         | Version                                       | Reason (1-2 line)                                                                   | Alternative rejected & why                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Workspace        | pnpm, Turborepo, Node.js, TypeScript                                                                           | Pending                                       | Share contracts and tasks across three apps                                         | Separate repositories require coordinated releases                    |
| Storefront       | Next.js App Router, React, Turbopack, next/image, next/font, Metadata API                                      | Pending                                       | Localize indexable product pages                                                    | A client-only catalog adds rendering work for search                  |
| Admin            | React, Vite, React Router                                                                                      | Pending                                       | Internal views need interactive navigation                                          | A second SSR service adds little for private pages                    |
| UI               | Tailwind CSS, shadcn/ui, Lucide React, Motion, Sonner                                                          | Pending                                       | Reuse accessible forms and feedback                                                 | Two design systems duplicate maintenance                              |
| Store components | Embla, next-intl, next-themes, Radix UI via components                                                         | Pending                                       | Localized galleries, controls and themes                                            | Handmade dialogs require additional focus management                  |
| Admin components | Apache ECharts, TanStack Table, Tiptap, React DayPicker, dnd-kit, React Dropzone, react-i18next, ThemeProvider | Pending                                       | Handle reports, bulk lists, localization and media ordering                         | Custom chart and editor engines need separate maintenance             |
| Data and forms   | Fetch, TanStack Query, Zustand, React Hook Form, Zod, date-fns                                                 | Pending                                       | Separate cached data from temporary UI state                                        | A single global cache blurs ownership                                 |
| Backend          | Express.js on Node.js                                                                                          | Pending                                       | Explicit routers and middleware support the module, service and repository layout   | NestJS introduces a framework-managed module and dependency container |
| Database         | PostgreSQL                                                                                                     | Pending                                       | Atomic stock and payment changes                                                    | Document-only storage complicates cross-record checks                 |
| ORM              | Prisma and Prisma Migrate                                                                                      | Pending                                       | Typed access with reviewed migrations                                               | Manual schema synchronization risks drift                             |
| API              | REST, Zod, OpenAPI document assembly, Swagger UI, openapi-to-postmanv2                                         | Implemented for the documented contract       | Generate, validate and serve one OpenAPI document and derive the Postman collection | Separate handwritten collections can drift                            |
| Authentication   | Express session middleware, JOSE JWT, HttpOnly cookies, RBAC and Argon2id                                      | Implemented for registration and session APIs | Rotate refresh proofs, recheck active sessions and limit staff actions              | Persistent browser storage exposes tokens to scripts                  |
| Jobs             | Redis, BullMQ, Node.js event emitter and scheduler service                                                     | Pending                                       | Retry committed outbox events                                                       | In-memory delivery alone loses pending work                           |
| Search           | PostgreSQL full-text search initially                                                                          | Pending                                       | Search the published catalog directly                                               | Defer Meilisearch until queries justify another index                 |
| Payments         | COD, bKash, SSLCommerz                                                                                         | Pending                                       | Support local collection paths                                                      | Stripe remains conditional on eligibility                             |
| Shipping         | Pathao, Steadfast, REDX                                                                                        | Pending                                       | Support multiple coverage areas                                                     | A single hardwired courier limits routing                             |
| Images           | Sharp with S3 or Cloudflare R2                                                                                 | Pending                                       | Store validated renditions outside the API process                                  | Local disk does not follow container replacements                     |
| Messaging        | Nodemailer, SMTP, Handlebars, Twilio                                                                           | Pending                                       | Render receipts and send transactional alerts                                       | Direct sends during checkout can delay orders                         |
| Security         | Helmet, CORS, CSRF middleware, rate-limit middleware                                                           | Pending                                       | Constrain browser requests and access                                               | Client checks cannot protect the API                                  |
| Observability    | Pino, Sentry, application readiness checks                                                                     | Pending                                       | Trace requests and check dependencies                                               | Console output alone lacks correlated errors                          |
| Hosting          | Docker and Compose, hosting vendor pending                                                                     | Pending                                       | Keep service boundaries portable                                                    | No provider commitment before cost review                             |
| CI/CD            | GitHub Actions, Dependabot, CODEOWNERS                                                                         | Pending                                       | Check changes inside the private repository                                         | Manual release checks are easy to miss                                |
| Testing          | Vitest, Supertest, React Testing Library, Playwright                                                           | Pending                                       | Exercise rules, HTTP, controls and purchase journeys                                | Unit tests alone miss browser integration                             |
| Quality          | Oxlint for API, ESLint for frontend, Prettier, EditorConfig                                                    | Pending                                       | Keep formatting consistent across apps                                              | Separate formatters create churn                                      |

## 2. Selection Criteria

1. Bangladesh payment and delivery support
2. Operating cost
3. Speed to build
4. Community support
5. Learning value
6. Job market

## 3. Payment Gateway Check

| Item                             | Answer                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| Sandbox available?               | Access unconfirmed. Require test credentials for each enabled adapter.                             |
| Account / merchant approval time | Await merchant onboarding for bKash and SSLCommerz.                                                |
| Supported methods                | COD, bKash and merchant-enabled SSLCommerz methods. Stripe conditional.                            |
| Server-side validation API       | Verify status, amount, order, merchant and currency through the contracted provider before credit. |
| Webhook / IPN support            | Confirm enabled notification types, payload and verification in sandbox. Reconcile delayed events. |
| Fees                             | Use signed merchant rates and settlement terms. No rate assumed.                                   |
| Refund method                    | Verify API or dashboard access per merchant. Record external proof before completion.              |

## 4. Decision Records

**[ADR-0001 · PostgreSQL and Prisma](adr/0001-database.md)** · Accepted · 2026-12-18

Checkout writes related order, line, reservation and payment records together. Concurrent submissions must respect the same inventory balance. Use PostgreSQL as the transactional store and Prisma for migrations and typed queries. Lock ordering and migrations need explicit tests.

**[ADR-0002 · Reserve at order submission](adr/0002-stock.md)** · Proposed · 2026-12-18

Adding a shirt to a cart should not prevent another shopper from buying it. Waiting until dispatch risks overselling. Create the hold with the order. Reduce physical stock only on handover. Callbacks can race with expiry.

**[ADR-0003 · Traceable receipt costs and operational profit](adr/0003-cost-recognition.md)** · Proposed · 2026-12-18

Inventory is purchased from different suppliers at changing unit costs. Staff need consistent cost, outstanding balances and profitability across receipt, shipment, return and refund. Use FIFO among sellable receipt lots at each warehouse. Carry exact cost through transfer, shipment and recovered inventory. Recognize internal sales and COGS on verified delivery and record corrections as compensating events. Lot-level allocation and recovered cost quantities must be validated. The reports are internal operating summaries, not statutory accounts.

## 5. Costs

| Item                            | Free tier limit      | Monthly cost                          |
| ------------------------------- | -------------------- | ------------------------------------- |
| Application, database and Redis | No allowance assumed | Hosting quote pending                 |
| Storage and delivery            | No allowance assumed | Stored GB plus requests and egress    |
| SMS and SMTP                    | No allowance assumed | Sent messages × contracted unit rates |
| Payment and courier             | Contract dependent   | Transaction, delivery and return fees |

# 09. Folder Structure & Conventions

| Field        | Value      |
| ------------ | ---------- |
| Document ID  | DOC-09     |
| Phase        | Design     |
| Owner        | Nirob      |
| Status       | Draft      |
| Version      | 1.0        |
| Created      | 2026-12-18 |
| Last updated | 2026-12-20 |

## 1. Repository Layout

Private pnpm workspace orchestrated by Turborepo, with Express.js on Node.js in apps/api. The repository URL is pending. The tree shows ownership boundaries.

```text
shaaj/
├── .github/
├── apps/
│   ├── web/src/app/[locale]/
│   ├── admin/src/
│   └── api/
│       ├── docs/
│       │   ├── openapi/
│       │   └── postman/
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── enums/
│       │   ├── models/
│       │   │   ├── analytics.prisma
│       │   │   ├── backup.prisma
│       │   │   └── ...
│       │   ├── migrations/
│       │   ├── seed.ts
│       │   └── seeds/
│       ├── scripts/
│       │   └── docs/
│       └── src/
│           ├── app.ts
│           ├── server.ts
│           ├── bootstrap/
│           ├── common/
│           ├── config/
│           ├── docs/
│           ├── generated/
│           ├── infrastructure/
│           │   └── backup/
│           ├── integrations/
│           └── modules/
│               ├── finance/
│               ├── expenses/
│               ├── supplier-payables/
│               ├── quality-control/
│               ├── purchase-returns/
│               ├── support/
│               ├── fraud-prevention/
│               └── privacy/
├── packages/
│   ├── api-client/
│   ├── types/
│   ├── validators/
│   ├── ui/
│   ├── eslint-config/
│   └── typescript-config/
├── docs/
├── docker-compose.yml
├── docker-compose.prod.yml
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

## 2. Folder Responsibilities

| Path                                                                                 | Contains                                                                       | Rule                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/web                                                                             | Locale routes, account pages and checkout                                      | Use the shared API client. Never trust cached totals.                                                                                                                                                                                                                                                                      |
| apps/admin                                                                           | React Router views and staff features                                          | Hide unavailable actions and enforce permissions again on the server.                                                                                                                                                                                                                                                      |
| apps/api/src/routes                                                                  | Route composition for the public, customer and staff HTTP surfaces             | Mount module routers under the public API prefix.                                                                                                                                                                                                                                                                          |
| apps/api/src/modules                                                                 | Express routers, controllers, Zod schemas, services and repositories by domain | Implement each responsibility in its existing scaffolded file when that file matches the feature.                                                                                                                                                                                                                          |
| apps/api/src/integrations                                                            | Courier, storage, communication and payment adapters                           | Translate provider data at the boundary.                                                                                                                                                                                                                                                                                   |
| apps/api/src/infrastructure                                                          | Prisma, queues, cache, events, mail and backup tooling                         | Keep business rules in modules; restrict backup and restore to operators.                                                                                                                                                                                                                                                  |
| apps/api/src/common                                                                  | Shared middleware, error mappers, schemas and validation                       | Avoid feature dependencies.                                                                                                                                                                                                                                                                                                |
| apps/api/src/config and bootstrap                                                    | Configuration and startup                                                      | `app.ts` composes HTTP middleware and mounts routes. `bootstrap/dependencies.ts` builds runtime dependencies. `server.ts` starts HTTP, `bootstrap/shutdown.setup.ts` closes the listener and Prisma, and `bootstrap/worker.setup.ts` starts background jobs. Active session configuration lives in `config/jwt.config.ts`. |
| apps/api/prisma                                                                      | Schema, enums, models, migrations and seeds                                    | Review migration SQL and keep applied migrations immutable.                                                                                                                                                                                                                                                                |
| apps/api/src/docs and scripts                                                        | OpenAPI assembly and export tools                                              | use src/docs and scripts/docs; generated files live under apps/api/docs.                                                                                                                                                                                                                                                   |
| packages                                                                             | Shared UI, types, validation, client and tooling                               | Avoid server dependencies in browser bundles.                                                                                                                                                                                                                                                                              |
| docs                                                                                 | Internal decisions and specifications                                          | Update with the affected feature.                                                                                                                                                                                                                                                                                          |
| .github                                                                              | Ownership, private issue templates, PR checks and Dependabot                   | Require review for sensitive changes.                                                                                                                                                                                                                                                                                      |
| `apps/api/prisma/models/analytics.prisma`                                            | Prisma model file                                                              | Stores visits and conversion linkage defined in DOC-06.                                                                                                                                                                                                                                                                    |
| `apps/api/src/modules/analytics/schemas/record-visit.schema.ts`                      | Request validation                                                             | Validates the visit payload for POST /visits. Use the existing analytics controller, service and repository.                                                                                                                                                                                                               |
| `apps/api/prisma/models/backup.prisma`                                               | Prisma model file                                                              | Stores restricted backup_runs metadata defined in DOC-06.                                                                                                                                                                                                                                                                  |
| `apps/api/src/modules/inventory/repositories/stock-lot.repository.ts`                | Data access                                                                    | Owns receipt-lot balances, provenance and locked FIFO allocation data. Existing inventory services coordinate transactions.                                                                                                                                                                                                |
| `apps/api/src/modules/finance/repositories/financial-event.repository.ts`            | Data access                                                                    | Persists immutable finance postings and source-event idempotency. Existing finance and inventory-cost services own posting rules.                                                                                                                                                                                          |
| `apps/api/src/modules/supplier-payables/repositories/supplier-invoice.repository.ts` | Data access                                                                    | Persists invoice evidence and receipt associations without duplicating payable entries.                                                                                                                                                                                                                                    |
| `apps/api/src/infrastructure/backup/backup-run.repository.ts`                        | Data access                                                                    | Stores restricted backup and restore verification metadata.                                                                                                                                                                                                                                                                |
| `apps/api/src/modules/health/admin-backup-runs.controller.ts`                        | Read-only admin HTTP controller                                                | Exposes read-only GET /admin/backup-runs with backup.read permission. No backup download or restore action.                                                                                                                                                                                                                |
| `apps/api/src/modules/health/schemas/filter-backup-runs.schema.ts`                   | Request validation                                                             | Validates backup-history filtering and pagination.                                                                                                                                                                                                                                                                         |
| `apps/api/src/modules/health/dto/backup-run-response.dto.ts`                         | Response contract                                                              | Defines safe backup-run response metadata only.                                                                                                                                                                                                                                                                            |

### API module responsibilities

- Use `*.routes.ts` for paths, HTTP methods, middleware composition and controller registration.
- Use `*.controller.ts` to parse request data with schemas, invoke a service or read repository, and translate results into HTTP responses. Keep permission middleware and body parser limits attached to the corresponding route.
- Use feature services for business decisions, provider orchestration and transaction boundaries. Pass the same Prisma transaction client into repository operations that participate in that transaction.
- Use repositories for record selection, persistence and SQL. Keep Prisma queries outside routers and controllers. Use DTOs or mappers for shared response projections.
- Use the existing `admin-*.routes.ts` and admin controllers for staff commands when the scaffold separates those endpoints. Categories and attributes own their routes, controllers and queries alongside the related product and variant modules.
- Coordinate audited catalog mutations in `modules/catalog/catalog-write.service.ts`. Product, category, size-guide and attribute services own their domain write rules.

The API boundary test checks mounted module source files for inline resource handlers and direct database member access from the HTTP layer. Use integration tests to verify request and response behavior after moving code between layers.

## 3. Naming Conventions

| Item                      | Convention                                                       |
| ------------------------- | ---------------------------------------------------------------- |
| Files                     | kebab-case with responsibility suffix, such as orders.service.ts |
| Components                | PascalCase, such as OrderSummary                                 |
| Functions / variables     | camelCase, such as reserveUnits                                  |
| Database tables / columns | Plural snake_case tables and snake_case columns                  |
| API routes                | Plural kebab-case resources under /api/v1                        |

## 4. Git Workflow

Proposed workflow: create feat/F-06-stock or fix/T-012-address branches from main. Use scoped commits such as `feat(inventory): reject excess reservations`. Protect main, require passing checks and CODEOWNERS review where appropriate, then squash merge. Link affected requirements and tests.

## 5. Code Quality

Oxlint covers the API. ESLint covers the clients. Prettier formats both. No hook is assumed. Run lint, type checks, tests and builds before merging.

## 6. Config & Secrets

The API loads backend configuration from `apps/api/.env`; copy `apps/api/.env.example` there for first-time setup. Admin and storefront configuration belongs in each app's own environment file. A root `.env` is not loaded by the API. The root `.gitignore` excludes private environment files while allowing examples to be committed. Confirm private files are ignored with `git check-ignore apps/api/.env apps/admin/.env apps/web/.env.local apps/api/.env.test`. Keep example files trackable and verify private files are not tracked before entering credentials.

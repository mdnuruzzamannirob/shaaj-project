# SHAAJ Extended · Express

A bilingual online apparel store and staff workspace for an inventory-led brand in Bangladesh.

[API documentation](07_api_documentation.md) · [Design documents](00_INDEX.md)

The repository is at the scaffold stage. This archive contains the complete planned folder structure and documentation. Source files, package manifests, environment examples and generated API files are placeholders. The root .gitignore excludes private environment files and permits example files. Initialize package scripts before using these commands; verify no private environment file is tracked before storing credentials. A live demo and product screenshots are pending a working build.

## Features

- Shop by collection, size and color, then pay online or on delivery.
- Receive purchases, move warehouse stock and reserve units during checkout.
- Track deliveries, manage returns and reconcile courier COD statements.
- Inspect received stock, manage supplier liabilities and purchase returns, and report operating profit.
- Record expenses, recover consented carts, review risk, answer support requests and manage personal data requests.

## Tech Stack

| Layer    | Technology                              |
| -------- | --------------------------------------- |
| Frontend | Next.js storefront and React/Vite admin |
| Backend  | Express.js on Node.js and TypeScript    |
| Database | PostgreSQL, Prisma, Redis               |
| Payment  | COD, bKash, SSLCommerz                  |
| Hosting  | Container deployment, host pending      |

## Architecture

[System architecture](08_system_architecture.md) describes the modular API, worker and external providers.

## Getting Started

### Prerequisites

Private repository access, Node.js, pnpm, Docker Compose, PostgreSQL and Redis. Confirm runtime and database versions with the first working lockfile and container definitions. Use merchant test accounts for payment verification.

### Installation

Proposed development commands for the implemented workspace. The scaffold alone cannot execute these steps. Set SHAAJ_REPO_URL to the private clone URL. Copy or populate examples only on first setup; existing local environment files remain empty until configured.

```bash
git clone "$SHAAJ_REPO_URL" shaaj
cd shaaj
pnpm install --frozen-lockfile
for dir in apps/api apps/admin; do
  test -f "$dir/.env" || cp "$dir/.env.example" "$dir/.env"
done
test -f apps/web/.env.local || cp apps/web/.env.example apps/web/.env.local
```

Populate local values and verify DATABASE_URL points to a disposable development database before migrating.

```bash
docker compose up -d postgres redis
pnpm --dir apps/api exec prisma migrate dev
pnpm --dir apps/api exec prisma db seed
pnpm dev
```

### Environment Variables

Backend settings are defined in `apps/api/.env.example` and loaded from `apps/api/.env`. Copy that example once, then fill only values needed for local work. Leave optional integrations disabled until their provider credentials and callback setup are available. See the [API environment guide](../apps/api/README.md#environment-setup) for secret generation, database setup and policy values. Keep browser configuration in the relevant app; never expose API secrets in a client build.

### Demo Accounts / Test Data

| Role     | Email                  | Password               |
| -------- | ---------------------- | ---------------------- |
| Customer | `buyer@example.com`    | Generate locally       |
| Admin    | `operator@example.com` | Use private setup flow |

These are fixture identities. No accounts have been provisioned.

### Payment Sandbox Testing

Place a one-unit test order. Complete hosted payment with provider test data. Verify the amount through the API, replay the notification and confirm a single receipt. Exercise cancellation and late verification before enabling production.

## Scripts

Planned workspace commands.

| Command        | What it does               |
| -------------- | -------------------------- |
| pnpm dev       | Start store, admin and API |
| pnpm lint      | Check source conventions   |
| pnpm typecheck | Validate TypeScript        |
| pnpm test      | Run Vitest suites          |
| pnpm test:e2e  | Exercise browser journeys  |
| pnpm build     | Build all applications     |

## Project Structure

[Repository layout](09_folder_structure.md) covers apps, shared packages and deployment files.

## Testing

Use the [test plan](14_test_plan.md) and isolated data. No suite has run yet. Include inspection, supplier credits, exact financial postings, privacy isolation and backup recovery.

Use Supertest against the Express app returned from app.ts; avoid binding server.ts for unit and HTTP integration tests.

## Deployment

Follow the [deployment guide](13_deployment_guide.md) after staging verification.

## Roadmap

[Milestones and tasks](10_task_board_roadmap.md) track development.

## Known Issues

Package scripts, sandbox access, hosting and production policies remain unverified. OpenAPI and Postman exports require implemented routes and schemas.

## Contributing

Internal changes go through a private pull request. Include linked requirements and test evidence.

## License

Private project. See [usage and third-party terms](15_changelog_and_license.md).

## Author

Nirob · SHAAJ

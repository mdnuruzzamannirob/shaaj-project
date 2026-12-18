# SHAAJ Extended · Express

A bilingual online apparel store and staff workspace for an inventory-led brand in Bangladesh.

[API documentation](docs/07_api_documentation.md) · [Design documents](docs/00_INDEX.md)

The repository is at the scaffold stage. This archive contains the complete planned folder structure and documentation. Source files, package manifests, environment examples and generated API files are placeholders. The root .gitignore excludes private environment files and permits example files. Initialize package scripts before using these commands; verify no private environment file is tracked before storing credentials. A live demo and product screenshots are pending a working build.

## Features

- Shop by collection, size and color, then pay online or on delivery.
- Receive purchases, move warehouse stock and reserve units during checkout.
- Track deliveries, manage returns and reconcile courier COD statements.
- Inspect received stock, manage supplier liabilities and purchase returns, and report operating profit.
- Record expenses, recover consented carts, review risk, answer support requests and manage personal data requests.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js storefront and React/Vite admin |
| Backend | Express.js on Node.js and TypeScript |
| Database | PostgreSQL, Prisma, Redis |
| Payment | COD, bKash, SSLCommerz |
| Hosting | Container deployment, host pending |

## Architecture

[System architecture](docs/08_system_architecture.md) describes the modular API, worker and external providers.

## Getting Started

### Prerequisites

Private repository access, Node.js, pnpm, Docker Compose, PostgreSQL and Redis. Confirm runtime and database versions with the first working lockfile and container definitions. Use merchant test accounts for payment verification.

### Installation

Proposed development commands for the implemented workspace. The scaffold alone cannot execute these steps. Set SHAAJ_REPO_URL to the private clone URL. Copy or populate examples only on first setup; existing local environment files remain empty until configured.

```bash
git clone "$SHAAJ_REPO_URL" shaaj
cd shaaj
pnpm install --frozen-lockfile
for dir in . apps/api apps/admin; do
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

Proposed configuration. Only the two public API base URLs belong in browser builds.

| Variable | Required | Description | Example (fake) |
| --- | --- | --- | --- |
| DATABASE_URL | Yes | API PostgreSQL connection | postgresql://localhost/shaaj |
| REDIS_URL | Yes | Cache and job broker | redis://localhost:6379 |
| JWT_ACCESS_SECRET | Yes | Access signing material | Locally generated |
| JWT_REFRESH_SECRET | Yes | Independent refresh proof | Different local secret |
| WEB_ORIGIN | Yes | Store origin | http://localhost:3000 |
| ADMIN_ORIGIN | Yes | Staff origin | http://localhost:5173 |
| NEXT_PUBLIC_API_URL | Yes | Store API base | http://localhost:4000/api/v1 |
| VITE_API_URL | Yes | Admin API base | http://localhost:4000/api/v1 |
| SMTP_URL | Email | Mail relay | smtp://localhost:1025 |
| PAYMENT_MODE | Yes | Provider environment | sandbox |
| BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD | bKash | Merchant authentication | Sandbox secret references |
| SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD | SSLCommerz | Store validation | Sandbox credentials |
| COURIER_CREDENTIALS | Courier | Server-only provider configuration | Sandbox secret reference |
| S3_ENDPOINT, S3_BUCKET | Media | Object store endpoint and bucket | Local test bucket |
| S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY | Key-based media access | Storage authorization | Local secret references |
| TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM | SMS | Message transport | Test sender references |
| SENTRY_DSN | Monitoring | Error destination | Test project reference |

### Demo Accounts / Test Data

| Role | Email | Password |
| --- | --- | --- |
| Customer | `buyer@example.com` | Generate locally |
| Admin | `operator@example.com` | Use private setup flow |

These are fixture identities. No accounts have been provisioned.

### Payment Sandbox Testing

Place a one-unit test order. Complete hosted payment with provider test data. Verify the amount through the API, replay the notification and confirm a single receipt. Exercise cancellation and late verification before enabling production.

## Scripts

Planned workspace commands.

| Command | What it does |
| --- | --- |
| pnpm dev | Start store, admin and API |
| pnpm lint | Check source conventions |
| pnpm typecheck | Validate TypeScript |
| pnpm test | Run Vitest suites |
| pnpm test:e2e | Exercise browser journeys |
| pnpm build | Build all applications |

## Project Structure

[Repository layout](docs/09_folder_structure.md) covers apps, shared packages and deployment files.

## Testing

Use the [test plan](docs/14_test_plan.md) and isolated data. No suite has run yet. Include inspection, supplier credits, exact financial postings, privacy isolation and backup recovery.

Use Supertest against the Express app returned from app.ts; avoid binding server.ts for unit and HTTP integration tests.

## Deployment

Follow the [deployment guide](docs/13_deployment_guide.md) after staging verification.

## Roadmap

[Milestones and tasks](docs/10_task_board_roadmap.md) track development.

## Known Issues

Package scripts, sandbox access, hosting and production policies remain unverified. OpenAPI and Postman exports require implemented routes and schemas.

## Contributing

Internal changes go through a private pull request. Include linked requirements and test evidence.

## License

Private project. See [usage and third-party terms](docs/15_changelog_and_license.md).

## Author

Nirob · SHAAJ

# SHAAJ Extended · Express API

Express.js on Node.js is the backend for the storefront and staff application.

- [Project documentation](../../docs/00_INDEX.md)
- [API contract](../../docs/07_api_documentation.md)
- [REST artifact generation](docs/README.md)
- [Database schema](../../docs/06_database_schema.md)
- [Development setup](../../docs/11_README_template.md)

## Environment setup

For the isolated local PostgreSQL, Redis and Mailpit setup and remaining provider fields, see the [local environment guide](../../docs/local-environment-guide.md).

The API reads its private environment from `apps/api/.env`. Start with the checked-in [`apps/api/.env.example`](.env.example):

```bash
cp apps/api/.env.example apps/api/.env
```

Run the command from the repository root, and only on first setup so existing local values are not overwritten. The API scripts load this file from the API workspace; a root `.env` is not used.

For a working local database, set `DATABASE_URL` to a PostgreSQL database you can safely migrate. A typical URL has this form:

```text
postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public
```

Get the host, port, database name and credentials from your local PostgreSQL setup or your database provider. URL-encode special characters in the username or password. Then run:

```bash
corepack pnpm --filter @shaaj/api exec prisma migrate dev
```

Generate a different random value for each application secret. Paste the output of `openssl rand -base64 32` into `JWT_ACCESS_SECRET`, `EMAIL_VERIFICATION_SECRET` and, when using the readiness endpoint, `READINESS_TOKEN`. Keep these values private and stable; do not reuse one value for multiple settings.

`WEB_ORIGIN` and `ADMIN_ORIGIN` are the browser origins allowed by the local API. Keep them distinct. Configure `SMTP_URL` and `MAIL_FROM` only when you have an SMTP service; get those values from that service. Email verification proofs require `EMAIL_VERIFICATION_SECRET`, whether or not delivery is configured.

Optional integrations are disabled by default. To enable payments, courier booking, SMS or object storage, first obtain credentials and endpoint details from the relevant merchant/provider console, then follow the matching config section in `.env.example`. Do not guess credentials, warehouse UUIDs, store IDs or public callback URLs. Payment providers require their sandbox mode and valid HTTPS callback URLs; keep their enable flags false during local development unless that setup is ready.

Checkout quotes and self-service returns require business-approved policy values. Leave `CHECKOUT_TAX_RATE_BP`, `CHECKOUT_TAX_ROUNDING`, `CHECKOUT_COD_MAX_PAISA` and `RETURN_WINDOW_DAYS` blank until the responsible owner supplies them. Tax rate is an integer from 0 to 10,000 basis points; rounding must be `down` or `half-up`; the COD maximum must be a positive integer in paisa; and the return window must be 1-365 days. The API intentionally keeps those features unavailable when required policy is missing or invalid. `CART_INACTIVITY_SECONDS` may stay blank to keep detection off; when enabled, use 60-2,592,000 seconds. Retention accepts `off`, `report-only` or `apply`; obtain approval before using `apply`.

Never commit `apps/api/.env` or paste secret values into issues, logs or browser-exposed environment variables. For deployment, configure only the needed values in the API runtime's secret manager; see the [deployment guide](../../docs/13_deployment_guide.md).

## Entry points

`src/app.ts` composes Express middleware. `src/routes/index.ts` and `src/routes/admin.routes.ts` mount the public, customer and staff module routers. `src/bootstrap/dependencies.ts` builds the runtime dependencies used by `src/server.ts`. `src/bootstrap/worker.setup.ts` is the stock hold worker entry point.

Implemented routes are documented in the [API contract](../../docs/07_api_documentation.md), with delivery status in the [task board](../../docs/10_task_board_roadmap.md). Follow the [module responsibilities](../../docs/09_folder_structure.md#api-module-responsibilities) when extending a feature.

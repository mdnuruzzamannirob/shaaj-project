# Local API environment guide

The API reads `apps/api/.env`; keep it private and do not copy secrets into chat or commit them. The local setup uses `compose.local.yml` for isolated development services. The local S3-compatible service uses ephemeral storage: uploaded objects are lost on restart; the bucket is recreated automatically. Its PostgreSQL password is a public development-only value and must never be used for production.

## Start and stop

From the repository root, with Docker running:

```sh
DOCKER_CONTEXT=default docker compose -p shaaj-local -f compose.local.yml up -d --wait
pnpm --filter @shaaj/api exec prisma migrate deploy
pnpm --filter @shaaj/api dev
```

API: http://localhost:4000/api/v1/health. Local mail inbox: http://localhost:8025. Mailpit captures mail rather than delivering it to real inboxes. PostgreSQL uses `127.0.0.1:55432`; Redis uses `127.0.0.1:56379`. To stop the services while keeping the database:

```sh
DOCKER_CONTEXT=default docker compose -p shaaj-local -f compose.local.yml stop
```

The database is stored in a Docker volume; avoid `down -v` unless you intend to delete local data. If another Docker context is appropriate on your machine, use that context instead of `default`. If a port is already occupied, change the Compose host port and matching URL in `apps/api/.env` together.

Existing JWT, verification and readiness secrets are retained. Generate each separately with `openssl rand -hex 32` if creating a fresh `.env`; keep them stable while sessions and verification links are in use. The API's README explains first-time setup and secret handling.

## Values requiring a decision

- Checkout requires `CHECKOUT_TAX_RATE_BP` (0–10000), `CHECKOUT_TAX_ROUNDING` (`down` or `half-up`), and `CHECKOUT_COD_MAX_PAISA` (positive integer). Your file already contains tax and COD numbers, but they are not verified business policy. `CHECKOUT_TAX_ROUNDING=half-up` is a local test choice, so the configured values enable checkout quoting; confirm all three before real use. Obtain the owner's policy or deliberately choose test-only values for local experiments; do not treat examples as production policy. One taka is 100 paisa, and 100 basis points is 1%.
- `RETURN_WINDOW_DAYS=7` is a local testing choice, not an approved policy; replace it with the approved 1–365 day window before real use. `RETURN_EXCLUDED_VARIANT_IDS` is optional: leave blank or enter comma-separated existing variant UUIDs.
- `STOCK_HOLD_SECONDS` is already set; confirm the duration with the business before relying on it. `CHECKOUT_QUOTE_SECONDS` and `CHECKOUT_ALLOW_COUPON_ON_SALE` are also local policy choices.
- `CART_INACTIVITY_SECONDS` may remain blank to disable detection; otherwise use 60–2592000 seconds and enable recovery email only when desired and an HTTPS `WEB_ORIGIN` is available; the worker rejects an HTTP origin when it is enabled. `COD_RECONCILIATION_ENABLED` controls the optional worker. `PRIVACY_RETENTION_MODE=off` is safe until a retention policy is approved; `PRIVACY_RETENTION_HOLDS` depends on that policy. Do not use `apply` without an approved policy.

## Optional providers

Leave the flags false until each provider is configured and tested. Put credentials directly in your private `.env`; restart the API (and worker if used) after changes. Account access, merchant approval, actual credentials and business identifiers cannot be derived locally.

- **bKash:** The local `.env` contains publicly documented sandbox credentials; a token request succeeded against this project’s v2 sandbox endpoint. For account-specific or live credentials use the [bKash developer/merchant integration process](https://developer.bka.sh/). Supply a publicly reachable HTTPS `BKASH_CALLBACK_URL` pointing to `/api/v1/payments/bkash/callback`, set a positive `STOCK_HOLD_SECONDS`, then enable `PAYMENT_MODE=sandbox` and `BKASH_ENABLED=true`. A localhost URL cannot receive provider callbacks.
- **SSLCommerz:** The local `.env` contains the `testbox` example from the [official SDK](https://github.com/sslcommerz/SSLCommerz-Python); its authentication has not been verified. If it does not work, [create a sandbox account](https://developer.sslcommerz.com/registration/) and obtain `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD`. Configure public HTTPS `SSLCOMMERZ_SUCCESS_URL`, `SSLCOMMERZ_FAIL_URL`, `SSLCOMMERZ_CANCEL_URL`, and `SSLCOMMERZ_IPN_URL`; the implemented IPN endpoint is `/api/v1/payments/sslcommerz/callback`. Success/failure/cancel destinations need an appropriate reachable application flow. Set a positive stock hold, `PAYMENT_MODE=sandbox`, then `SSLCOMMERZ_ENABLED=true`. Verify end-to-end callbacks before relying on this integration.
- **Pathao:** The local `.env` contains public sandbox credentials; token and store-list requests succeeded. The shared test account contains other users’ test stores, so do not select one arbitrarily. Set `PATHAO_WAREHOUSE_STORES` to a JSON object mapping actual local warehouse UUIDs to provider integer store IDs, then set `PATHAO_SANDBOX_ENABLED=true`.
- **Steadfast:** Obtain `STEADFAST_API_KEY` and `STEADFAST_SECRET_KEY` from the merchant, set `STEADFAST_WAREHOUSE_ID` to the relevant existing warehouse UUID, and only then set `STEADFAST_ENABLED=true`.
- **REDX:** Obtain sandbox `REDX_ACCESS_TOKEN` and set `REDX_WAREHOUSE_STORES` to a JSON object mapping actual local warehouse UUIDs to provider integer store IDs; then set `REDX_SANDBOX_ENABLED=true`.
- **Twilio:** Get `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and an SMS-capable `TWILIO_FROM` from the [Twilio Console](https://www.twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account); check country and trial restrictions and recipient consent before setting `TWILIO_SMS_ENABLED=true`.
- **S3-compatible image storage:** LocalStack and a local media bucket are configured for temporary testing, but objects are lost when the storage container restarts. For durable storage, create a bucket and credentials with the required upload permission. Set `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_PUBLIC_BASE_URL` to the real public media URL. For a non-AWS provider, also set its `S3_ENDPOINT` and the appropriate `S3_FORCE_PATH_STYLE` value. The public base must actually serve uploaded objects. Blank bucket/base disables image storage.

These are configuration instructions, not evidence that any external provider or policy has been accepted in production.

# API documentation · SHAAJ Extended (Express)

[API contract](../../../docs/07_api_documentation.md) · [Technology decisions](../../../docs/04_tech_stack_decisions.md)

The root API contract is the maintained source for endpoint summaries, request and response examples, and behavioral rules. OpenAPI and Postman files are generated from that contract. Edit the source contract, then regenerate the artifacts; do not edit generated files directly.

| File                                                                         | Purpose                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| [openapi.json](openapi/openapi.json)                                         | Generated OpenAPI specification and input to Swagger UI |
| [SHAAJ.postman_collection.json](postman/SHAAJ.postman_collection.json)       | Collection generated from the API contract              |
| [local environment](postman/environments/local.postman_environment.json)     | Local base URL and non-secret test values               |
| [staging environment](postman/environments/staging.postman_environment.json) | Staging base URL and non-secret test values             |

## Generate and validate

From the repository root, run:

```bash
pnpm --filter @shaaj/api docs:generate
pnpm --filter @shaaj/api docs:validate
pnpm --filter @shaaj/api docs:check
```

Generation writes the OpenAPI specification and converts it to a Postman collection with `openapi-to-postmanv2`. Validation checks JSON syntax, documented operation counts, unique operation IDs, required path parameters, security references, request parity, cookie handling, CSRF/idempotency headers, and safe environments. `docs:check` also verifies the checked-in exports exactly match regenerated output; CI runs this check. The generated schemas reflect documented examples; DOC-07 remains authoritative for full validation rules and behavior.

With the API running locally, open `http://localhost:4000/api/v1/docs/` for Swagger UI or `http://localhost:4000/api/v1/openapi.json` for the raw specification. The API server reads the checked-in OpenAPI export, so run generation after changing the contract.

The OpenAPI and Postman artifacts can also be generated separately with `pnpm --filter @shaaj/api docs:export:openapi` and `pnpm --filter @shaaj/api docs:generate:postman`.

The collection's `baseUrl` defaults to `http://localhost:4000/api/v1`. The local environment uses that value. The staging environment leaves `baseUrl` blank until the deployment URL is confirmed. Session cookies are managed by the Postman cookie jar. For browser-style mutations, obtain a CSRF token from `GET /auth/csrf` and set the `csrfToken` collection variable. Never commit production credentials or tokens in Postman environments.

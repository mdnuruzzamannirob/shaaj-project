# API documentation · SHAAJ Extended (Express)

[API contract](../../../docs/07_api_documentation.md) · [Technology decisions](../../../docs/04_tech_stack_decisions.md)

The root API contract is the maintained source for endpoint summaries, request and response examples, and behavioral rules. OpenAPI and Postman files are generated from that contract. Edit the source contract, then regenerate the artifacts; do not edit generated files directly.

| File                                                                         | Purpose                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| [openapi.json](openapi/openapi.json)                                         | Generated OpenAPI specification and input to Swagger UI |
| [SHAAJ.postman_collection.json](postman/SHAAJ.postman_collection.json)       | Collection generated from the exported specification    |
| [local environment](postman/environments/local.postman_environment.json)     | Local base URL and non-secret test values               |
| [staging environment](postman/environments/staging.postman_environment.json) | Staging base URL and non-secret test values             |

## Generate and validate

From the repository root, run:

```bash
pnpm --filter @shaaj/api docs:generate
pnpm --filter @shaaj/api docs:validate
```

Generation writes the OpenAPI specification and its Postman collection. Validation checks JSON syntax, documented operation counts, unique operation IDs, required path parameters, and parity between the two artifacts. The generated schemas reflect the examples in the contract; DOC-07 remains authoritative for full validation rules and behavior.

The collection's `baseUrl` defaults to `http://localhost:4000/api/v1`. Session cookies are managed by the Postman cookie jar. For browser-style mutations, obtain a CSRF token from `GET /auth/csrf` and set the `csrfToken` collection variable. Never commit production credentials or tokens in Postman environments.

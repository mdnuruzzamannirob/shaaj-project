# API documentation · SHAAJ Extended (Express)

[API contract](../../../docs/07_api_documentation.md) · [Technology decisions](../../../docs/04_tech_stack_decisions.md)

The root API contract is the design reference. The generated artifacts below are reserved paths in this scaffold; they contain no exported specification yet.

| File | Purpose |
| --- | --- |
| [openapi.json](openapi/openapi.json) | Generated OpenAPI specification and input to Swagger UI |
| [SHAAJ.postman_collection.json](postman/SHAAJ.postman_collection.json) | Collection generated from the exported specification |
| [local environment](postman/environments/local.postman_environment.json) | Local base URL and non-secret test values |
| [staging environment](postman/environments/staging.postman_environment.json) | Staging base URL and non-secret test values |

## Generation workflow

1. Implement the registered routes, Zod validation, response schemas, cookie security and API errors under `apps/api/src/`.
2. Register operations alongside Express routes with the same Zod request/response schemas in src/docs/openapi.document.ts and openapi.schemas.ts. Serve the assembled document in Swagger UI through bootstrap/swagger.setup.ts.
3. Wire [export-openapi.mjs](../scripts/docs/export-openapi.mjs) to export the document to `openapi/openapi.json`.
4. Wire [validate-openapi.mjs](../scripts/docs/validate-openapi.mjs) to validate the export and fail on drift.
5. Wire [generate-postman.mjs](../scripts/docs/generate-postman.mjs) to convert the validated export using openapi-to-postmanv2.
6. Make [generate-api-docs.mjs](../scripts/docs/generate-api-docs.mjs) orchestrate these steps in CI. Use the [OpenAPI integration test](../test/integration/openapi.integration-spec.ts) to compare the registered API and exported contract.

Swagger UI consumes the OpenAPI specification. The Postman collection is a generated derivative. The empty artifacts and scripts in this structure are intentionally not represented as executable or import-ready files. Never commit production tokens in Postman environments.

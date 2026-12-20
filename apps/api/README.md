# SHAAJ Extended · Express API

Express.js on Node.js is the backend for the storefront and staff application.

- [Project documentation](../../docs/00_INDEX.md)
- [API contract](../../docs/07_api_documentation.md)
- [REST artifact generation](docs/README.md)
- [Database schema](../../docs/06_database_schema.md)
- [Development setup](../../docs/11_README_template.md)

## Entry points

`src/app.ts` composes Express middleware. `src/routes/index.ts` and `src/routes/admin.routes.ts` mount the public, customer and staff module routers. `src/bootstrap/dependencies.ts` builds the runtime dependencies used by `src/server.ts`. `src/bootstrap/worker.setup.ts` is the stock hold worker entry point.

Implemented routes are documented in the [API contract](../../docs/07_api_documentation.md), with delivery status in the [task board](../../docs/10_task_board_roadmap.md). Follow the [module responsibilities](../../docs/09_folder_structure.md#api-module-responsibilities) when extending a feature.

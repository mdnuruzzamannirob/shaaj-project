# SHAAJ Extended · Express API

Express.js on Node.js is the backend for the storefront and staff application.

- [Project documentation](../../docs/00_INDEX.md)
- [API contract](../../docs/07_api_documentation.md)
- [REST artifact generation](docs/README.md)
- [Database schema](../../docs/06_database_schema.md)
- [Development setup](../../docs/11_README_template.md)

## Entry points

app.ts assembles the Express application and module routers; server.ts owns Node HTTP startup and shutdown. bootstrap/dependencies.ts wires services and adapters, passport.setup.ts configures auth, and worker.setup.ts configures jobs.

The API is a scaffold. Implement package scripts, configuration, modules and migrations before attempting a build or deployment.

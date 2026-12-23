import type { Express, RequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "../docs/openapi.document.ts";

const sendOpenApiDocument: RequestHandler = (_request, response) => {
  response
    .set("Cache-Control", "public, max-age=300")
    .type("application/json")
    .json(openApiDocument);
};

export function setupSwagger(app: Express): void {
  app.get("/api/v1/openapi.json", sendOpenApiDocument);
  app.use(
    "/api/v1/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: "SHAAJ Extended API",
      swaggerOptions: {
        validatorUrl: null,
        persistAuthorization: false,
      },
    }),
  );
}

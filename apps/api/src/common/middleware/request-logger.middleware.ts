import { performance } from "node:perf_hooks";
import type { RequestHandler } from "express";
import type { Logger } from "pino";
import { logger } from "../../config/logger.config.ts";

export function createRequestLogger(destination: Logger = logger): RequestHandler {
  return (request, response, next) => {
    const start = performance.now();

    function fields() {
      const route: unknown = request.route?.path;
      return {
        requestId: response.locals.requestId,
        method: request.method,
        route: typeof route === "string" ? route : undefined,
        durationMs: Math.round(performance.now() - start),
      };
    }

    response.once("finish", () => {
      const event = { ...fields(), status: response.statusCode };
      if (response.statusCode >= 500) {
        destination.error(event, "HTTP request failed");
      } else {
        destination.info(event, "HTTP request completed");
      }
    });

    response.once("close", () => {
      if (!response.writableFinished) destination.warn(fields(), "HTTP connection closed early");
    });

    next();
  };
}

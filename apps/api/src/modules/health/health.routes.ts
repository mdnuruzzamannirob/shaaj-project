import express from "express";
import { createHealthController } from "./health.controller.ts";

export interface ReadinessConfig {
  token?: string;
  databaseUrl?: string;
  redisUrl?: string;
}

export function createHealthRouter(config: ReadinessConfig = {}): express.Router {
  const router = express.Router();

  const controller = createHealthController(config);
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", controller.liveness);

  router.get("/ready", controller.readiness);

  return router;
}

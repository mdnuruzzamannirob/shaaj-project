import { createHash, timingSafeEqual } from "node:crypto";
import express from "express";
import { checkDatabase } from "./indicators/database.health.ts";
import { checkRedis } from "./indicators/redis.health.ts";

export interface ReadinessConfig {
  token?: string;
  databaseUrl?: string;
  redisUrl?: string;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

const unavailable = { error: { code: "UNAVAILABLE", message: "Service unavailable" } };

export function createHealthRouter(config: ReadinessConfig = {}): express.Router {
  const router = express.Router();
  const expected = config.token && Buffer.byteLength(config.token) >= 32
    ? digest(`Bearer ${config.token}`)
    : undefined;

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", (_request, response) => {
    response.json({ ok: true });
  });

  router.get("/ready", async (request, response) => {
    const authorization = request.get("authorization") ?? "";
    if (!expected || !timingSafeEqual(expected, digest(authorization))) {
      response.status(403).json({ error: { code: "ACCESS_DENIED", message: "Access denied" } });
      return;
    }

    if (!config.databaseUrl || !config.redisUrl) {
      response.status(503).json(unavailable);
      return;
    }

    const checks = await Promise.allSettled([
      checkDatabase(config.databaseUrl),
      checkRedis(config.redisUrl),
    ]);
    if (checks.some(({ status }) => status === "rejected")) {
      response.status(503).json(unavailable);
      return;
    }

    response.json({ ok: true });
  });

  return router;
}

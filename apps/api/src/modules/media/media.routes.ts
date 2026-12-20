import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createMediaController } from "./media.controller.ts";
const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Media storage is unavailable" } },
};

export function createMediaRouter(prisma: PrismaClient, config: SessionConfig, storage?: ImageStorage): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "media.read");
  const unavailable: express.RequestHandler = (_request, response, next) => {
    if (storage) next();
    else response.status(503).json(errors[503]);
  };

  const controller = createMediaController(prisma, storage);
  router.get("/", requireRead, unavailable, controller.listMedia);

  router.get("/:id", requireRead, unavailable, controller.getMedia);

  router.post("/", requireStaffPermission(prisma, config, "media.create", true), unavailable,
    express.json({ limit: "7mb", inflate: false }), controller.upload,
  );
  return router;
}

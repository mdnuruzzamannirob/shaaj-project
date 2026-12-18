import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { settingSchema } from "./schemas/update-settings.schema.ts";
import { SettingWriteError, writeSetting } from "./settings.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const selection = { id: true, key: true, value: true, public: true } as const;

export function createAdminSettingsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "settings.read");

  router.get("/", requireRead, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit, q } = query.data;
    const where = { key: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await prisma.$transaction([
      prisma.setting.count({ where }),
      prisma.setting.findMany({
        where, select: selection, orderBy: { key: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items, page, limit, total });
  });

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const setting = await prisma.setting.findUnique({ where: { id: id.data }, select: selection });
    if (!setting) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(setting);
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const id = z.uuid().safeParse(request.params.id);
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const input = settingSchema.safeParse(request.body);
      if ((update && !id.success) || !key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeSetting(prisma, response.locals.staffActor, key.data, input.data, id.data));
      } catch (error) {
        if (!(error instanceof SettingWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "128kb" });
  router.post("/", requireStaffPermission(prisma, config, "settings.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "settings.update", true), json, write(true));
  return router;
}

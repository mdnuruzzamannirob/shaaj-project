import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { settingSchema } from "./schemas/update-settings.schema.ts";
import { findSettingRecord, listSettingRecords } from "./settings.repository.ts";
import { SettingWriteError, writeSetting } from "./settings.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminSettingsController(prisma: PrismaClient) {
  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const id = z.uuid().safeParse(request.params.id);
      const key = z
        .string()
        .trim()
        .min(1)
        .max(100)
        .safeParse(request.get("Idempotency-Key"));
      const input = settingSchema.safeParse(request.body);
      if ((update && !id.success) || !key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(
          await writeSetting(
            prisma,
            response.locals.staffActor,
            key.data,
            input.data,
            id.data,
          ),
        );
      } catch (error) {
        if (!(error instanceof SettingWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listSettings: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit, q } = query.data;
    const where = { key: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listSettingRecords(prisma, where, page, limit);
    response.json({ items, page, limit, total });
  };

  const getSetting: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const setting = await findSettingRecord(prisma, id.data);
    if (!setting) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(setting);
  };

  return { listSettings, getSetting, write };
}

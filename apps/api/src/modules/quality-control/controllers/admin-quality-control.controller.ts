import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { accessDenied } from "../../../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { createInspectionInput, inspectionId } from "../schemas/create-inspection.schema.ts";
import { inspectionQuery as query } from "../schemas/filter-inspections.schema.ts";
import { cancelInspectionInput, completeInspectionInput } from "../schemas/record-inspection-result.schema.ts";
import { claimInspection, readInspection, readInspectionPage, recordInspectionResult } from "../services/inspection.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const idempotencyKey = z.string().trim().min(1).max(100);

const nextDay = (day: string) => new Date(new Date(day).getTime() + 86_400_000);

const resultInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("complete"), data: completeInspectionInput }),
  z.object({ operation: z.literal("cancel"), data: cancelInspectionInput }),
]);

export function createQualityControlController(prisma: PrismaClient) {
  function recordResult(operation: "complete" | "cancel"): express.RequestHandler {
    return async (request, response) => {
      const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
      const id = inspectionId.safeParse(request.params.id);
      const input = resultInput.safeParse({ operation, data: request.body });
      if (!key.success || !id.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await recordInspectionResult(prisma, response.locals.staffActor, key.data, id.data, input.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listInspections: RequestHandler = async (request, response) => {
    const parsed = query.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { warehouseId, status, from, to, page, limit } = parsed.data;
    const where = {
      status, ...(warehouseId ? { lot: { stock: { warehouseId } } } : {}),
      createdAt: { gte: from ? new Date(from) : undefined, lt: to ? nextDay(to) : undefined },
    };
    const result = await readInspectionPage(prisma, where, page, limit);
    response.json(result);
  };

  const getInspection: RequestHandler = async (request, response) => {
    const id = inspectionId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const inspection = await readInspection(prisma, id.data);
    if (!inspection) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(inspection);
  };

  const handleClaimInspection: RequestHandler = async (request, response) => {
    const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = createInspectionInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await claimInspection(prisma, response.locals.staffActor, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { listInspections, getInspection, claimInspection: handleClaimInspection, recordResult };
}

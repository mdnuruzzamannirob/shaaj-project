import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { approvedReturnClaims } from "../inventory/repositories/stock-lot.repository.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { createInspectionInput, inspectionId } from "./schemas/create-inspection.schema.ts";
import { cancelInspectionInput, completeInspectionInput } from "./schemas/record-inspection-result.schema.ts";
import { claimInspection, recordInspectionResult } from "./services/inspection.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const query = searchablePagination.omit({ q: true }).extend({
  warehouseId: inspectionId.optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to);
const idempotencyKey = z.string().trim().min(1).max(100);
const nextDay = (day: string) => new Date(new Date(day).getTime() + 86_400_000);
const selection = {
  id: true, lotId: true, inspectorId: true, quantity: true, accepted: true, rejected: true,
  reason: true, status: true, createdAt: true, inspectedAt: true,
  lot: { select: { quarantineQty: true, stock: { select: { warehouseId: true, variantId: true } } } },
} satisfies Prisma.InspectionSelect;
const resultInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("complete"), data: completeInspectionInput }),
  z.object({ operation: z.literal("cancel"), data: cancelInspectionInput }),
]);

async function withQuarantineBalance(
  transaction: Prisma.TransactionClient,
  rows: Prisma.InspectionGetPayload<{ select: typeof selection }>[],
) {
  const lotIds = rows.map(({ lotId }) => lotId);
  const returns = await approvedReturnClaims(transaction, lotIds);
  const pending = await transaction.inspection.groupBy({
    by: ["lotId"], where: { lotId: { in: lotIds }, status: "pending" },
    _sum: { quantity: true },
  });
  const claimed = new Map(pending.map((row) => [row.lotId, row._sum.quantity ?? 0]));
  return rows.map(({ lot, ...row }) => ({
    ...row, ...lot.stock, quarantine: lot.quarantineQty,
    availableToInspect: lot.quarantineQty - (claimed.get(row.lotId) ?? 0) - (returns.get(row.lotId)?.quarantine ?? 0),
  }));
}

export function createQualityControlRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "quality-control.read");
  const inspect = requireStaffPermission(prisma, config, "quality-control.inspect", true);
  const complete = requireStaffPermission(prisma, config, "quality-control.complete", true);
  const json = express.json({ limit: "8kb" });

  router.get("/", read, async (request, response) => {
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
    const result = await prisma.$transaction(async (transaction) => {
      const [total, rows] = await Promise.all([
        transaction.inspection.count({ where }),
        transaction.inspection.findMany({
          where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit, take: limit,
        }),
      ]);
      return { total, page, limit, items: await withQuarantineBalance(transaction, rows) };
    }, { isolationLevel: "RepeatableRead" });
    response.json(result);
  });

  router.get("/:id", read, async (request, response) => {
    const id = inspectionId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const inspection = await prisma.$transaction(async (transaction) => {
      const row = await transaction.inspection.findUnique({ where: { id: id.data }, select: selection });
      return row ? (await withQuarantineBalance(transaction, [row]))[0] : undefined;
    }, { isolationLevel: "RepeatableRead" });
    if (!inspection) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(inspection);
  });

  router.post("/", inspect, json, async (request, response) => {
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
  });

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

  router.post("/:id/complete", complete, json, recordResult("complete"));
  router.post("/:id/cancel", inspect, json, recordResult("cancel"));
  return router;
}

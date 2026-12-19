import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { createSupplierInput } from "./schemas/create-supplier.schema.ts";
import { updateSupplierInput } from "./schemas/update-supplier.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { writeSupplier } from "./suppliers.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const supplierSelection = { id: true, name: true, phone: true, email: true, active: true } as const;
const idempotencyKey = z.string().trim().min(1).max(100);
const supplierWrite = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), data: createSupplierInput }),
  z.object({ operation: z.literal("update"), id: z.uuid(), data: updateSupplierInput }),
]);

function textContains(q: string) {
  return { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

export function createSuppliersRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "suppliers.read");

  router.get("/", read, async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const match = textContains(q);
    const where = q ? { OR: [{ name: match }, { phone: match }, { email: match }] } : {};
    const [total, items] = await prisma.$transaction([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where, select: supplierSelection, orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit, take: limit,
      }),
    ], { isolationLevel: "RepeatableRead" });
    response.json({ items, page, limit, total });
  });

  router.get("/:id", read, async (request, response) => {
    const parsed = z.uuid().safeParse(request.params.id);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const supplier = await prisma.supplier.findUnique({ where: { id: parsed.data }, select: supplierSelection });
    if (!supplier) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(supplier);
  });

  router.get("/:id/purchases", read, requireStaffPermission(prisma, config, "purchases.read"), async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    const parsed = searchablePagination.safeParse(request.query);
    if (!id.success || !parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const where = { supplierId: id.data, ...(q ? { reference: textContains(q) } : {}) };
    const [supplier, total, items] = await prisma.$transaction([
      prisma.supplier.findUnique({ where: { id: id.data }, select: { id: true } }),
      prisma.purchase.count({ where }),
      prisma.purchase.findMany({
        where, select: { id: true, reference: true, status: true, createdAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      }),
    ], { isolationLevel: "RepeatableRead" });
    if (!supplier) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json({ items, page, limit, total });
  });

  function write(operation: "create" | "update"): express.RequestHandler {
    return async (request, response) => {
      const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
      const input = supplierWrite.safeParse({ operation, id: request.params.id, data: request.body });
      if (!key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await writeSupplier(prisma, response.locals.staffActor, key.data, input.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "suppliers.create", true), json, write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, "suppliers.update", true), json, write("update"));
  return router;
}

import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { createSupplierInput } from "./schemas/create-supplier.schema.ts";
import { updateSupplierInput } from "./schemas/update-supplier.schema.ts";
import { findSupplierRecord, listSupplierPurchaseRecords, listSupplierRecords } from "./suppliers.repository.ts";
import { writeSupplier } from "./suppliers.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const idempotencyKey = z.string().trim().min(1).max(100);

const supplierWrite = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), data: createSupplierInput }),
  z.object({ operation: z.literal("update"), id: z.uuid(), data: updateSupplierInput }),
]);

function textContains(q: string) {
  return { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

export function createSuppliersController(prisma: PrismaClient) {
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

  const listSuppliers: RequestHandler = async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const match = textContains(q);
    const where = q ? { OR: [{ name: match }, { phone: match }, { email: match }] } : {};
    const [total, items] = await listSupplierRecords(prisma, where, page, limit);
    response.json({ items, page, limit, total });
  };

  const getSupplier: RequestHandler = async (request, response) => {
    const parsed = z.uuid().safeParse(request.params.id);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const supplier = await findSupplierRecord(prisma, parsed.data);
    if (!supplier) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(supplier);
  };

  const listSupplierPurchases: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    const parsed = searchablePagination.safeParse(request.query);
    if (!id.success || !parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const where = { supplierId: id.data, ...(q ? { reference: textContains(q) } : {}) };
    const [supplier, total, items] = await listSupplierPurchaseRecords(prisma, id.data, where, page, limit);
    if (!supplier) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json({ items, page, limit, total });
  };

  return { listSuppliers, getSupplier, listSupplierPurchases, write };
}

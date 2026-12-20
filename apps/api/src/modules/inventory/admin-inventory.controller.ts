import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { listDamagedStockRecords } from "./repositories/damaged-stock.repository.ts";
import { listStockAlertRecords } from "./repositories/inventory.repository.ts";
import { findStockMovementRecord, listStockMovementRecords } from "./repositories/stock-movement.repository.ts";
import { findWarehouseRecord, listWarehouseRecords } from "./repositories/warehouse.repository.ts";
import { adjustStockInput } from "./schemas/adjust-stock.schema.ts";
import { createWarehouseInput, updateWarehouseInput } from "./schemas/create-warehouse.schema.ts";
import { damagedStockActionInput } from "./schemas/dispose-damaged-stock.schema.ts";
import { damageQuery, stockQuery } from "./schemas/filter-inventory.schema.ts";
import { transferStockInput } from "./schemas/transfer-stock.schema.ts";
import { recordDamagedStockAction } from "./services/damaged-stock.service.ts";
import { readStock, readStockPage } from "./services/inventory.service.ts";
import { adjustStock, transferStock } from "./services/stock-movement.service.ts";
import { saveStockThreshold } from "./services/stock-threshold.service.ts";
import { saveWarehouse } from "./services/warehouse.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const idInput = z.uuid().transform((id) => id.toLowerCase());

const keyInput = z.string().trim().min(1).max(100);

const thresholdInput = z.strictObject({ threshold: z.int().min(0).max(2_147_483_647) });

const movementInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("adjust"), data: adjustStockInput }),
  z.object({ operation: z.literal("transfer"), data: transferStockInput }),
]);

const warehouseWrite = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), data: createWarehouseInput }),
  z.object({ operation: z.literal("update"), id: idInput, data: updateWarehouseInput }),
]);

function textContains(value: string) {
  return { contains: value.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

export function createWarehousesController(prisma: PrismaClient) {
  function write(operation: "create" | "update"): express.RequestHandler {
    return async (request, response) => {
      const key = keyInput.safeParse(request.get("Idempotency-Key"));
      const input = warehouseWrite.safeParse({ operation, id: request.params.id, data: request.body });
      if (!key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await saveWarehouse(prisma, response.locals.staffActor, key.data, input.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listWarehouses: RequestHandler = async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const match = textContains(q);
    const where = q ? { OR: [{ name: match }, { code: match }] } : {};
    const [total, items] = await listWarehouseRecords(prisma, where, page, limit);
    response.json({ items, page, limit, total });
  };

  const getWarehouse: RequestHandler = async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const warehouse = await findWarehouseRecord(prisma, id.data);
    if (!warehouse) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(warehouse);
  };

  return { listWarehouses, getWarehouse, write };
}

export function createInventoryController(prisma: PrismaClient) {
  function movement(operation: "adjust" | "transfer"): express.RequestHandler {
    return async (request, response) => {
      const key = keyInput.safeParse(request.get("Idempotency-Key"));
      const parsed = movementInput.safeParse({ operation, data: request.body });
      if (!key.success || !parsed.success) {
        response.status(400).json(errors[400]);
        return;
      }
      const actor = response.locals.staffActor;
      try {
        const result = parsed.data.operation === "adjust"
          ? await adjustStock(prisma, actor, key.data, parsed.data.data)
          : await transferStock(prisma, actor, key.data, parsed.data.data);
        response.json(result);
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listStock: RequestHandler = async (request, response) => {
    const parsed = stockQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit, warehouseId, variantId } = parsed.data;
    const where: Prisma.StockWhereInput = {
      warehouseId, variantId,
      ...(q ? { variant: { sku: textContains(q) } } : {}),
    };
    const { aggregate, items } = await readStockPage(prisma, where, page, limit);
    const onHand = aggregate._sum.onHand ?? 0;
    const reserved = aggregate._sum.reserved ?? 0;
    response.json({
      items,
      page, limit, total: aggregate._count, onHand, reserved, available: onHand - reserved,
    });
  };

  const listAlerts: RequestHandler = async (request, response) => {
    const parsed = stockQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit, warehouseId, variantId } = parsed.data;
    const [counts, items] = await listStockAlertRecords(prisma, { q, page, limit, warehouseId, variantId });
    response.json({ items, page, limit, total: counts[0].total });
  };

  const listDamagedStock: RequestHandler = async (request, response) => {
    const parsed = damageQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { warehouseId, variantId, page, limit } = parsed.data;
    const damaged = { damagedQty: { gt: 0 } };
    const stock = { warehouseId, variantId };
    const where = { ...damaged, stock };
    const [total, rows, sums] = await listDamagedStockRecords(prisma, where, stock, damaged, page, limit);
    response.json({
      items: rows.map((row) => ({
        lotId: row.id, sku: row.stock.variant.sku, warehouseId: row.stock.warehouseId,
        quantity: row.damagedQty, unitCost: Number(row.unitCost), receiptLineId: row.receiptLineId,
      })),
      page, limit, total, onHand: sums._sum.onHand ?? 0, reserved: sums._sum.reserved ?? 0,
    });
  };

  const getStock: RequestHandler = async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const stock = await readStock(prisma, id.data);
    if (!stock) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(stock);
  };

  const updateThreshold: RequestHandler = async (request, response) => {
    const key = keyInput.safeParse(request.get("Idempotency-Key"));
    const id = idInput.safeParse(request.params.id);
    const input = thresholdInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await saveStockThreshold(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const recordDamage: RequestHandler = async (request, response) => {
    const key = keyInput.safeParse(request.get("Idempotency-Key"));
    const input = damagedStockActionInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await recordDamagedStockAction(prisma, response.locals.staffActor, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { listStock, listAlerts, listDamagedStock, getStock, updateThreshold, recordDamage, movement };
}

export function createMovementsController(prisma: PrismaClient) {
  const listQuery = searchablePagination.extend({ stockId: idInput.optional(), reference: idInput.optional() });

  const listMovements: RequestHandler = async (request, response) => {
    const parsed = listQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit, stockId, reference } = parsed.data;
    const where = { stockId, reference, ...(q ? { reason: textContains(q) } : {}) };
    const [total, items] = await listStockMovementRecords(prisma, where, page, limit);
    response.json({ items, page, limit, total });
  };

  const getMovement: RequestHandler = async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const row = await findStockMovementRecord(prisma, id.data);
    if (!row) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(row);
  };

  return { listMovements, getMovement };
}

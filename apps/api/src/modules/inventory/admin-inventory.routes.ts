import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import { adjustStockInput } from "./schemas/adjust-stock.schema.ts";
import { damagedStockActionInput } from "./schemas/dispose-damaged-stock.schema.ts";
import { recordDamagedStockAction } from "./services/damaged-stock.service.ts";
import { transferStockInput } from "./schemas/transfer-stock.schema.ts";
import { adjustStock, transferStock } from "./services/stock-movement.service.ts";
import { createWarehouseInput, updateWarehouseInput } from "./schemas/create-warehouse.schema.ts";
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
const movementSelection = {
  id: true, stockId: true, lotId: true, receiptLineId: true, kind: true, delta: true,
  reason: true, reference: true, createdAt: true, verifiedCountRef: true, verifiedCount: true,
} as const;
const stockQuery = searchablePagination.extend({ warehouseId: idInput.optional(), variantId: idInput.optional() });
const damageQuery = stockQuery.omit({ q: true });
const warehouseSelection = { id: true, name: true, code: true, active: true } as const;
const stockSelection = {
  id: true, warehouseId: true, variantId: true, onHand: true, reserved: true, threshold: true,
} as const;
const warehouseWrite = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), data: createWarehouseInput }),
  z.object({ operation: z.literal("update"), id: idInput, data: updateWarehouseInput }),
]);

function textContains(value: string) {
  return { contains: value.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}

async function lotBalances(transaction: Prisma.TransactionClient, stockIds: string[]) {
  const rows = await transaction.stockLot.groupBy({
    by: ["stockId"], where: { stockId: { in: stockIds } }, _sum: { quarantineQty: true, damagedQty: true },
  });
  return new Map(rows.map(({ stockId, _sum }) => [
    stockId, { quarantine: _sum.quarantineQty ?? 0, damaged: _sum.damagedQty ?? 0 },
  ]));
}

function stockResponse(
  row: Prisma.StockGetPayload<{ select: typeof stockSelection }>,
  lots: ReadonlyMap<string, { quarantine: number; damaged: number }>,
) {
  return { ...row, ...(lots.get(row.id) ?? { quarantine: 0, damaged: 0 }), available: row.onHand - row.reserved };
}

export function createWarehousesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "warehouses.read");

  router.get("/", read, async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const match = textContains(q);
    const where = q ? { OR: [{ name: match }, { code: match }] } : {};
    const [total, items] = await prisma.$transaction([
      prisma.warehouse.count({ where }),
      prisma.warehouse.findMany({
        where, select: warehouseSelection, orderBy: { code: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ], { isolationLevel: "RepeatableRead" });
    response.json({ items, page, limit, total });
  });

  router.get("/:id", read, async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const warehouse = await prisma.warehouse.findUnique({ where: { id: id.data }, select: warehouseSelection });
    if (!warehouse) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(warehouse);
  });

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

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "warehouses.create", true), json, write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, "warehouses.update", true), json, write("update"));
  return router;
}

export function createInventoryRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "inventory.read");

  router.get("/", read, async (request, response) => {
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
    const { aggregate, items } = await prisma.$transaction(async (transaction) => {
      const [aggregate, rows] = await Promise.all([
        transaction.stock.aggregate({ where, _sum: { onHand: true, reserved: true }, _count: true }),
        transaction.stock.findMany({
          where, select: stockSelection, orderBy: [{ warehouseId: "asc" }, { variantId: "asc" }],
          skip: (page - 1) * limit, take: limit,
        }),
      ]);
      const lots = await lotBalances(transaction, rows.map(({ id }) => id));
      return { aggregate, items: rows.map((row) => stockResponse(row, lots)) };
    }, { isolationLevel: "RepeatableRead" });
    const onHand = aggregate._sum.onHand ?? 0;
    const reserved = aggregate._sum.reserved ?? 0;
    response.json({
      items,
      page, limit, total: aggregate._count, onHand, reserved, available: onHand - reserved,
    });
  });

  router.get("/alerts", read, async (request, response) => {
    const parsed = stockQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit, warehouseId, variantId } = parsed.data;
    const warehouseMatch = warehouseId ? Prisma.sql`AND s.warehouse_id = ${warehouseId}::uuid` : Prisma.empty;
    const variantMatch = variantId ? Prisma.sql`AND s.variant_id = ${variantId}::uuid` : Prisma.empty;
    const skuMatch = q ? Prisma.sql`AND strpos(lower(v.sku), lower(${q})) > 0` : Prisma.empty;
    const belowThreshold = Prisma.sql`
      FROM stock AS s
      JOIN warehouses AS w ON w.id = s.warehouse_id AND w.active
      JOIN variants AS v ON v.id = s.variant_id AND v.active
      WHERE s.on_hand - s.reserved <= s.threshold ${warehouseMatch} ${variantMatch} ${skuMatch}
    `;
    const [counts, items] = await prisma.$transaction([
      prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${belowThreshold}`,
      prisma.$queryRaw`
        SELECT s.id, s.warehouse_id AS "warehouseId", s.variant_id AS "variantId", w.code AS "warehouseCode",
               v.sku, s.on_hand AS "onHand", s.reserved, s.threshold, s.on_hand - s.reserved AS available,
               CASE WHEN s.on_hand = s.reserved THEN 'out_of_stock' ELSE 'low_stock' END AS severity
        ${belowThreshold}
        ORDER BY available ASC, v.sku ASC, s.id ASC OFFSET ${(page - 1) * limit} LIMIT ${limit}
      `,
    ], { isolationLevel: "RepeatableRead" });
    response.json({ items, page, limit, total: counts[0].total });
  });

  router.get("/damaged-stock", read, async (request, response) => {
    const parsed = damageQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { warehouseId, variantId, page, limit } = parsed.data;
    const damaged = { damagedQty: { gt: 0 } };
    const stock = { warehouseId, variantId };
    const where = { ...damaged, stock };
    const [total, rows, sums] = await prisma.$transaction([
      prisma.stockLot.count({ where }),
      prisma.stockLot.findMany({
        where, orderBy: [{ receivedAt: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
        select: {
          id: true, damagedQty: true, unitCost: true, receiptLineId: true,
          stock: { select: { warehouseId: true, variant: { select: { sku: true } } } },
        },
      }),
      prisma.stock.aggregate({
        where: { ...stock, lots: { some: damaged } }, _sum: { onHand: true, reserved: true },
      }),
    ], { isolationLevel: "RepeatableRead" });
    response.json({
      items: rows.map((row) => ({
        lotId: row.id, sku: row.stock.variant.sku, warehouseId: row.stock.warehouseId,
        quantity: row.damagedQty, unitCost: Number(row.unitCost), receiptLineId: row.receiptLineId,
      })),
      page, limit, total, onHand: sums._sum.onHand ?? 0, reserved: sums._sum.reserved ?? 0,
    });
  });

  router.get("/:id", read, async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const stock = await prisma.$transaction(async (transaction) => {
      const row = await transaction.stock.findUnique({ where: { id: id.data }, select: stockSelection });
      return row ? stockResponse(row, await lotBalances(transaction, [row.id])) : null;
    }, { isolationLevel: "RepeatableRead" });
    if (!stock) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(stock);
  });

  router.patch("/:id", requireStaffPermission(prisma, config, "inventory.update", true), express.json({ limit: "8kb" }), async (request, response) => {
    const key = keyInput.safeParse(request.get("Idempotency-Key"));
    const id = idInput.safeParse(request.params.id);
    const input = thresholdInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await writeProcurement(prisma, response.locals.staffActor, key.data, {
        collection: "inventory", action: "inventory.update", operation: "update", id: id.data, data: input.data,
      }, (transaction) => transaction.stock.update({
        where: { id: id.data }, data: input.data, select: { id: true },
      })));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });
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
  const json = express.json({ limit: "8kb" });
  router.post("/adjustments", requireStaffPermission(prisma, config, "inventory.adjust", true), json, movement("adjust"));
  router.post("/transfers", requireStaffPermission(prisma, config, "inventory.transfer", true), json, movement("transfer"));
  router.post("/damaged-stock/actions", requireStaffPermission(prisma, config, "inventory.damage", true), json, async (request, response) => {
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
  });
  return router;
}

export function createMovementsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "movements.read");
  const listQuery = searchablePagination.extend({ stockId: idInput.optional(), reference: idInput.optional() });

  router.get("/", read, async (request, response) => {
    const parsed = listQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit, stockId, reference } = parsed.data;
    const where = { stockId, reference, ...(q ? { reason: textContains(q) } : {}) };
    const [total, items] = await prisma.$transaction([
      prisma.movement.count({ where }),
      prisma.movement.findMany({
        where, select: movementSelection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit,
      }),
    ], { isolationLevel: "RepeatableRead" });
    response.json({ items, page, limit, total });
  });

  router.get("/:id", read, async (request, response) => {
    const id = idInput.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const row = await prisma.movement.findUnique({ where: { id: id.data }, select: movementSelection });
    if (!row) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(row);
  });
  return router;
}

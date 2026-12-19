import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { activeLocationScope } from "../locations/locations.service.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
const text = z.string().trim().min(1).max(120);
const key = z.string().trim().min(1).max(100);
const locationIds = z.array(id).max(2000).refine((values) => new Set(values).size === values.length);
const zoneSchema = z.strictObject({ name: text, active: z.boolean(), locationIds });
const methodSchema = z.strictObject({ zoneId: id, carrier: text, name: text, fee: z.int().min(0).max(Number.MAX_SAFE_INTEGER), active: z.boolean() });
const zoneUpdate = zoneSchema.partial().refine((value) => Object.keys(value).length > 0);
const methodUpdate = methodSchema.partial().refine((value) => Object.keys(value).length > 0);
const publicQuery = searchablePagination.omit({ q: true }).extend({ locationId: id });
const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const zoneSelect = { id: true, name: true, active: true, locations: { select: { locationId: true }, orderBy: { locationId: "asc" } } } as const;
const methodSelect = { id: true, zoneId: true, carrier: true, name: true, fee: true, active: true } as const;
type ZoneRow = Prisma.ZoneGetPayload<{ select: typeof zoneSelect }>;
type MethodRow = Prisma.ShippingMethodGetPayload<{ select: typeof methodSelect }>;
function zoneResponse({ locations, ...zone }: ZoneRow) { return { ...zone, locationIds: locations.map((item) => item.locationId) }; }
function methodResponse(method: MethodRow) {
  const fee = Number(method.fee);
  if (!Number.isSafeInteger(fee)) throw new RangeError("Shipping fee exceeds safe integer range");
  return { ...method, fee };
}
function contains(q: string) { return { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const }; }

export function createShippingMethodsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();
  router.get("/", async (request, response) => {
    const query = publicQuery.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const { locationId, page, limit } = query.data;
    const result = await prisma.$transaction(async (tx) => {
      const location = await tx.location.findFirst({
        where: { ...activeLocationScope(), id: locationId },
        select: { id: true, parentId: true, parent: { select: { parentId: true } } },
      });
      if (!location) return { items: [], total: 0 };
      const ancestry = [location.id, location.parentId, location.parent?.parentId].filter((value): value is string => Boolean(value));
      const mappings = await tx.zoneLocation.findMany({ where: { locationId: { in: ancestry } }, select: { locationId: true, zoneId: true, zone: { select: { active: true } } } });
      const closest = ancestry.map((item) => mappings.find((mapping) => mapping.locationId === item)).find(Boolean);
      if (!closest?.zone.active) return { items: [], total: 0 };
      const where = { zoneId: closest.zoneId, active: true };
      const [total, items] = await Promise.all([
        tx.shippingMethod.count({ where }),
        tx.shippingMethod.findMany({ where, select: methodSelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
      ]);
      return { total, items: items.map(methodResponse) };
    }, { isolationLevel: "RepeatableRead" });
    response.json({ ...result, page, limit });
  });
  return router;
}

export function createShippingAdminRouter(prisma: PrismaClient, config: SessionConfig, kind: "zones" | "shipping-methods"): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, `${kind}.read`);
  router.get("/", read, async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) { response.status(400).json(errors[400]); return; }
    const { q, page, limit } = parsed.data;
    const where = q ? { name: contains(q) } : {};
    if (kind === "zones") {
      const [total, rows] = await prisma.$transaction([prisma.zone.count({ where }), prisma.zone.findMany({ where, select: zoneSelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit })], { isolationLevel: "RepeatableRead" });
      response.json({ items: rows.map(zoneResponse), page, limit, total });
    } else {
      const [total, rows] = await prisma.$transaction([prisma.shippingMethod.count({ where }), prisma.shippingMethod.findMany({ where, select: methodSelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit })], { isolationLevel: "RepeatableRead" });
      response.json({ items: rows.map(methodResponse), page, limit, total });
    }
  });
  router.get("/:id", read, async (request, response) => {
    const parsed = id.safeParse(request.params.id);
    if (!parsed.success) { response.status(400).json(errors[400]); return; }
    if (kind === "zones") {
      const row = await prisma.zone.findUnique({ where: { id: parsed.data }, select: zoneSelect });
      if (!row) { response.status(404).json(errors[404]); return; }
      response.json(zoneResponse(row));
    } else {
      const row = await prisma.shippingMethod.findUnique({ where: { id: parsed.data }, select: methodSelect });
      if (!row) { response.status(404).json(errors[404]); return; }
      response.json(methodResponse(row));
    }
  });
  function write(operation: "create" | "update"): express.RequestHandler {
    return async (request, response) => {
      const parsedKey = key.safeParse(request.get("Idempotency-Key"));
      const parsedId = operation === "update" ? id.safeParse(request.params.id) : undefined;
      const schema = kind === "zones" ? (operation === "create" ? zoneSchema : zoneUpdate) : (operation === "create" ? methodSchema : methodUpdate);
      const parsed = schema.safeParse(request.body);
      if (!parsedKey.success || (parsedId && !parsedId.success) || !parsed.success) { response.status(400).json(errors[400]); return; }
      const targetId = parsedId?.success ? parsedId.data : undefined;
      const data = parsed.data;
      try {
        const result = await writeProcurement(prisma, response.locals.staffActor, parsedKey.data, {
          collection: kind, action: kind === "zones" ? (operation === "create" ? "zone.create" : "zone.update") : (operation === "create" ? "shipping-method.create" : "shipping-method.update"), operation, id: targetId, data,
        }, async (tx) => {
          if (kind === "zones") {
            const value = data as z.infer<typeof zoneUpdate>;
            if (value.locationIds) {
              const count = await tx.location.count({ where: { ...activeLocationScope(), id: { in: value.locationIds } } });
              if (count !== value.locationIds.length) throw new ProcurementWriteError(400);
            }
            if (operation === "create") {
              const create = data as z.infer<typeof zoneSchema>;
              return tx.zone.create({ data: { name: create.name, active: create.active, locations: { create: create.locationIds.map((locationId) => ({ locationId })) } }, select: { id: true } });
            }
            await tx.$queryRaw`SELECT id FROM zones WHERE id = ${targetId}::uuid FOR UPDATE`;
            const zone = await tx.zone.update({ where: { id: targetId }, data: { name: value.name, active: value.active }, select: { id: true } });
            if (value.locationIds) {
              await tx.zoneLocation.deleteMany({ where: { zoneId: zone.id } });
              await tx.zoneLocation.createMany({ data: value.locationIds.map((locationId) => ({ locationId, zoneId: zone.id })) });
            }
            return zone;
          }
          const value = data as z.infer<typeof methodUpdate>;
          const methodData = { ...value, fee: value.fee === undefined ? undefined : BigInt(value.fee) };
          if (operation === "create") {
            const create = data as z.infer<typeof methodSchema>;
            return tx.shippingMethod.create({ data: { ...create, fee: BigInt(create.fee) }, select: { id: true } });
          }
          return tx.shippingMethod.update({ where: { id: targetId }, data: methodData, select: { id: true } });
        });
        response.json(result);
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }
  const json = express.json({ limit: "100kb" });
  router.post("/", requireStaffPermission(prisma, config, `${kind}.create`, true), json, write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, `${kind}.update`, true), json, write("update"));
  return router;
}

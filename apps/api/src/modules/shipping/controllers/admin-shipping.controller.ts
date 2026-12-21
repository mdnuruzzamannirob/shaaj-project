import type { RequestHandler } from "express";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import {
  methodResponse,
  zoneResponse,
} from "../dto/shipping-method-response.dto.ts";
import type { ShippingGateways } from "../interfaces/shipping-provider.interface.ts";
import {
  listShipments,
  readReturnCostIssues,
  readShipment,
} from "../repositories/shipments.repository.ts";
import {
  findShippingMethod,
  listConfiguredShippingMethods,
} from "../repositories/shipping-methods.repository.ts";
import {
  findShippingZone,
  listConfiguredZones,
} from "../repositories/shipping-zones.repository.ts";
import {
  createShipmentInput,
  shipmentId,
} from "../schemas/create-shipment.schema.ts";
import {
  methodSchema,
  methodUpdate,
  shippingId,
  shippingIdempotencyKey,
  zoneSchema,
  zoneUpdate,
} from "../schemas/create-shipping-zone.schema.ts";
import { updateShipmentStatusInput } from "../schemas/update-shipment-status.schema.ts";
import {
  createPreparedShipment,
  ShipmentError,
  transitionShipment,
} from "../services/shipment.service.ts";
import { saveShippingConfiguration } from "../services/shipping-rate.service.ts";
import {
  bookProviderShipment,
  reconcileProviderBooking,
} from "../services/shipping.service.ts";
import { syncProviderTracking } from "../services/tracking.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  503: {
    error: { code: "UNAVAILABLE", message: "Shipping provider unavailable" },
  },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function contains(q: string) {
  return {
    contains: q.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
}

export function createShippingAdminController(
  prisma: PrismaClient,
  kind: "zones" | "shipping-methods",
) {
  function write(operation: "create" | "update"): RequestHandler {
    return async (request, response) => {
      const key = shippingIdempotencyKey.safeParse(
        request.get("Idempotency-Key"),
      );
      const id =
        operation === "update"
          ? shippingId.safeParse(request.params.id)
          : undefined;
      const schema =
        kind === "zones"
          ? operation === "create"
            ? zoneSchema
            : zoneUpdate
          : operation === "create"
            ? methodSchema
            : methodUpdate;
      const input = schema.safeParse(request.body);
      if (!key.success || (id && !id.success) || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        const saved = await saveShippingConfiguration(
          prisma,
          response.locals.staffActor,
          key.data,
          kind,
          operation,
          input.data,
          id?.data,
        );
        response.json(saved);
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listConfigured: RequestHandler = async (request, response) => {
    const parsed = searchablePagination.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = parsed.data;
    const where = q ? { name: contains(q) } : {};
    if (kind === "zones") {
      const [total, rows] = await listConfiguredZones(
        prisma,
        where,
        page,
        limit,
      );
      response.json({ items: rows.map(zoneResponse), page, limit, total });
    } else {
      const [total, rows] = await listConfiguredShippingMethods(
        prisma,
        where,
        page,
        limit,
      );
      response.json({ items: rows.map(methodResponse), page, limit, total });
    }
  };

  const getConfigured: RequestHandler = async (request, response) => {
    const id = shippingId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    if (kind === "zones") {
      const zone = await findShippingZone(prisma, id.data);
      if (zone) response.json(zoneResponse(zone));
      else response.status(404).json(errors[404]);
    } else {
      const method = await findShippingMethod(prisma, id.data);
      if (method) response.json(methodResponse(method));
      else response.status(404).json(errors[404]);
    }
  };

  return { listConfigured, getConfigured, write };
}

export function createShipmentsController(
  prisma: PrismaClient,
  gateways: ShippingGateways,
) {
  const list: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    response.json(await listShipments(prisma, query.data));
  };
  const detail: RequestHandler = async (request, response) => {
    const id = shipmentId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const shipment = await readShipment(prisma, id.data);
    if (!shipment) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(shipment);
  };
  const returnInspection: RequestHandler = async (request, response) => {
    const id = shipmentId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const shipment = await readShipment(prisma, id.data);
    if (!shipment) { response.status(404).json(errors[404]); return; }
    if (shipment.status !== "rto") { response.status(409).json(errors[409]); return; }
    const issues = await readReturnCostIssues(prisma, id.data);
    response.json({ issues: issues.map(({ id, orderLineId, lotId, quantity }) => ({ costIssueId: id, orderLineId, lotId, quantity })) });
  };
  const create: RequestHandler = async (request, response) => {
    const input = createShipmentInput.safeParse(request.body);
    const key = shippingIdempotencyKey.safeParse(
      request.get("Idempotency-Key"),
    );
    if (!input.success || !key.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(
        input.data.carrier === "Manual"
          ? await createPreparedShipment(
              prisma,
              response.locals.staffActor,
              key.data,
              input.data,
            )
          : await bookProviderShipment(
              prisma,
              gateways,
              response.locals.staffActor,
              key.data,
              input.data,
            ),
      );
    } catch (error) {
      if (!(error instanceof ShipmentError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const transition: RequestHandler = async (request, response) => {
    const id = shipmentId.safeParse(request.params.id);
    const input = updateShipmentStatusInput.safeParse(request.body);
    const key = shippingIdempotencyKey.safeParse(
      request.get("Idempotency-Key"),
    );
    if (!id.success || !input.success || !key.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(
        input.data.action === "reconcile-booking"
          ? await reconcileProviderBooking(
              prisma,
              gateways,
              response.locals.staffActor,
              id.data,
              key.data,
              input.data,
            )
          : await transitionShipment(
              prisma,
              response.locals.staffActor,
              id.data,
              key.data,
              input.data,
            ),
      );
    } catch (error) {
      if (!(error instanceof ShipmentError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const sync: RequestHandler = async (request, response) => {
    const id = shipmentId.safeParse(request.params.id);
    const key = shippingIdempotencyKey.safeParse(
      request.get("Idempotency-Key"),
    );
    if (!id.success || !key.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(
        await syncProviderTracking(
          prisma,
          gateways,
          response.locals.staffActor,
          id.data,
          key.data,
        ),
      );
    } catch (error) {
      if (!(error instanceof ShipmentError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, detail, create, transition, sync, returnInspection };
}

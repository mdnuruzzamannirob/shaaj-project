import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../schemas/cancel-order.schema.ts";
import { orderIdSchema } from "../schemas/filter-orders.schema.ts";
import { updateOrderStatusInput } from "../schemas/update-order-status.schema.ts";
import { cancelOrder, OrderCancellationError } from "../services/order-cancellation.service.ts";
import { OrderPackingError, packOrder } from "../services/order-fulfillment.service.ts";
import { readOrderInvoice } from "../services/order-invoice.service.ts";
import { readStaffOrderDetail } from "../services/order-query.service.ts";

export function createAdminOrdersController(prisma: PrismaClient) {
  const readOrder = (read: (id: string) => Promise<object | null>): RequestHandler => async (request, response) => {
    const id = orderIdSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    const result = await read(id.data);
    if (!result) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }
    response.json(result);
  };

  const updateStatus: RequestHandler = async (request, response) => {
    const id = orderIdSchema.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = updateOrderStatusInput.safeParse(request.body);
    if (!id.success || !key.success || !input.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    try {
      const actor = response.locals.staffActor as { userId: string; sessionId: string };
      response.json(input.data.action === "pack"
        ? await packOrder(prisma, actor, id.data, key.data, input.data.reason)
        : await cancelOrder(prisma, id.data, key.data, input.data.reason, { staffId: actor.userId, sessionId: actor.sessionId }));
    } catch (error) {
      if (!(error instanceof OrderCancellationError) && !(error instanceof OrderPackingError)) throw error;
      const body = error.status === 403 ? { code: "ACCESS_DENIED", message: "Access denied" } : error.status === 404
        ? { code: "NOT_FOUND", message: "Record unavailable" }
        : { code: "CONFLICT", message: "Refresh before retrying" };
      response.status(error.status).json({ error: body });
    }
  };

  return {
    updateStatus,
    getDetail: readOrder((id) => readStaffOrderDetail(prisma, id)),
    getInvoice: readOrder(async (id) => (await readOrderInvoice(prisma, id, "staff"))?.body ?? null),
  };
}

import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdSchema } from "../schemas/filter-orders.schema.ts";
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

  return {
    getDetail: readOrder((id) => readStaffOrderDetail(prisma, id)),
    getInvoice: readOrder(async (id) => (await readOrderInvoice(prisma, id, "staff"))?.body ?? null),
  };
}

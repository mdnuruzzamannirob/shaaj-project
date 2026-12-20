import type { RequestHandler } from "express";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { methodResponse } from "../dto/shipping-method-response.dto.ts";
import { shippingId as id } from "../schemas/create-shipping-zone.schema.ts";
import { getEligibleShippingMethods } from "../services/shipping-zone.service.ts";

const publicQuery = searchablePagination.omit({ q: true }).extend({ locationId: id });

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createShippingMethodsController(prisma: PrismaClient) {
  const listEligibleMethods: RequestHandler = async (request, response) => {
    const query = publicQuery.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const { locationId, page, limit } = query.data;
    const result = await getEligibleShippingMethods(prisma, locationId, page, limit);
    response.json({ items: result.items.map(methodResponse), total: result.total, page, limit });
  };

  return { listEligibleMethods };
}

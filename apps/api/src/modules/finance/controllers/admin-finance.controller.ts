import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { inventoryValuation } from "../services/inventory-valuation.service.ts";

export function createFinanceController(prisma: PrismaClient) {
  const getInventoryValuation: RequestHandler = async (_request, response) => {
    response.json(await inventoryValuation(prisma));
  };

  return { getInventoryValuation };
}

import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { reportDateRange } from "../../analytics/schemas/date-range.schema.ts";
import { filterPostingSources } from "../schemas/filter-finance-report.schema.ts";
import { expenseReport } from "../services/expense-report.service.ts";
import { costOfGoodsSold, postingSources, profitLoss } from "../services/profit-loss.service.ts";
import { inventoryValuation } from "../services/inventory-valuation.service.ts";

export function createFinanceController(prisma: PrismaClient) {
  const getInventoryValuation: RequestHandler = async (_request, response) => {
    response.json(await inventoryValuation(prisma));
  };

  function report(read: (prisma: PrismaClient, from: string, to: string) => Promise<unknown>): RequestHandler {
    return async (request, response) => {
      const query = reportDateRange.safeParse(request.query);
      if (!query.success) {
        response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
        return;
      }
      response.json(await read(prisma, query.data.from, query.data.to));
    };
  }

  const getPostingSources: RequestHandler = async (request, response) => {
    const query = filterPostingSources.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    response.json(await postingSources(prisma, query.data));
  };

  return { getInventoryValuation, getProfitLoss: report(profitLoss), getCogs: report(costOfGoodsSold), getExpenseReport: report(expenseReport), getPostingSources };
}

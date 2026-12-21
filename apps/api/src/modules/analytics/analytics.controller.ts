import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { reportDateRange } from "./schemas/date-range.schema.ts";
import { salesReport } from "./services/sales-report.service.ts";

export function createAnalyticsController(prisma: PrismaClient) {
  const sales: RequestHandler = async (request, response) => {
    const query = reportDateRange.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check report dates" } });
      return;
    }
    response.json(await salesReport(prisma, query.data.from, query.data.to));
  };
  return { sales };
}

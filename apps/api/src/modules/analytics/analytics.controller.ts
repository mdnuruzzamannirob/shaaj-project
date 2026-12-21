import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { reportDateRange } from "./schemas/date-range.schema.ts";
import { recordVisitInput } from "./schemas/record-visit.schema.ts";
import { conversionReport, recordVisit } from "./services/analytics.service.ts";
import { customerReport } from "./services/customer-report.service.ts";
import { productReport } from "./services/product-report.service.ts";
import { salesReport } from "./services/sales-report.service.ts";

export function createAnalyticsController(prisma: PrismaClient) {
  function report(read: (prisma: PrismaClient, from: string, to: string) => Promise<unknown>): RequestHandler {
    return async (request, response) => {
      const query = reportDateRange.safeParse(request.query);
      if (!query.success) {
        response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check report dates" } });
        return;
      }
      response.json(await read(prisma, query.data.from, query.data.to));
    };
  }
  const visit: RequestHandler = async (request, response) => {
    const input = recordVisitInput.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check visit key" } });
      return;
    }
    await recordVisit(prisma, input.data.visitKey);
    response.json({ message: "Request accepted" });
  };
  return { sales: report(salesReport), conversion: report(conversionReport), products: report(productReport), customers: report(customerReport), visit };
}

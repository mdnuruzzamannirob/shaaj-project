import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { readNetReceiptRows } from "../analytics.repository.ts";

export async function salesReport(prisma: PrismaClient, from: string, to: string) {
  const [overall, ...days] = await readNetReceiptRows(prisma, from, to);
  const gross = BigInt(overall.gross);
  const refunded = BigInt(overall.refunded);
  return {
    orders: Number(overall.orders),
    grossReceipts: jsonPaisa(gross),
    refunds: jsonPaisa(refunded),
    revenue: jsonPaisa(gross - refunded),
    series: days.map((row) => ({ date: row.day, amount: jsonPaisa(BigInt(row.gross) - BigInt(row.refunded)) })),
  };
}

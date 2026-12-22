import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { readExpenseCategoryTotals } from "../repositories/finance.repository.ts";

export async function expenseReport(prisma: PrismaClient, from: string, to: string) {
  const rows = await readExpenseCategoryTotals(prisma, from, to);
  const total = rows.reduce((sum, row) => sum + BigInt(row.netPosted), 0n);
  return {
    total: jsonPaisa(total),
    categories: rows.map((row) => ({ ...row, netPosted: jsonPaisa(BigInt(row.netPosted)) })),
  };
}

import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { readCogsRows, readPostingSources, readProfitTotals } from "../repositories/finance.repository.ts";

export async function profitLoss(prisma: PrismaClient, from: string, to: string) {
  const rows = await readProfitTotals(prisma, from, to);
  const totals = new Map(rows.map(({ kind, amount }) => [kind, BigInt(amount)]));
  const amount = (kind: string) => totals.get(kind) ?? 0n;
  const netRevenue = -amount("revenue") - amount("refund_credit");
  const cogs = amount("cogs") + amount("cogs_reversal");
  const grossProfit = netRevenue - cogs;
  const expenses = amount("expense") + amount("expense_reversal");
  const fees = amount("settlement_fee");
  const stockLoss = amount("stock_loss");
  return {
    netRevenue: jsonPaisa(netRevenue),
    cogs: jsonPaisa(cogs),
    grossProfit: jsonPaisa(grossProfit),
    expenses: jsonPaisa(expenses),
    fees: jsonPaisa(fees),
    stockLoss: jsonPaisa(stockLoss),
    operatingProfit: jsonPaisa(grossProfit - expenses - fees - stockLoss),
  };
}

export async function costOfGoodsSold(prisma: PrismaClient, from: string, to: string) {
  const sources = await readCogsRows(prisma, from, to);
  const total = sources.reduce((sum, row) => sum + BigInt(row.netCogs), 0n);
  return {
    cogs: jsonPaisa(total),
    rows: sources.map((row) => ({
      sku: row.sku,
      deliveredUnits: jsonPaisa(BigInt(row.deliveredUnits)),
      returnedSellableUnits: jsonPaisa(BigInt(row.returnedSellableUnits)),
      netCogs: jsonPaisa(BigInt(row.netCogs)),
    })),
  };
}

export async function postingSources(prisma: PrismaClient, { from, to, page, limit }: {
  from: string; to: string; page: number; limit: number;
}) {
  const sources = await readPostingSources(prisma, from, to, page, limit);
  return {
    items: sources.slice(0, limit).map((row) => ({ ...row, amount: jsonPaisa(row.amount) })),
    page, limit, hasMore: sources.length > limit,
  };
}

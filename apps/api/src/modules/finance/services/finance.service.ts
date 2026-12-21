import type { Prisma } from "../../../generated/prisma/client.ts";
import { appendFinancialEvent } from "../repositories/financial-event.repository.ts";

export async function postSettlementFee(
  tx: Prisma.TransactionClient, source: "settlement" | "cod-batch-line", id: string, amount: bigint, recognizedAt: Date,
) {
  if (amount === 0n) return;
  return appendFinancialEvent(tx, { data: {
    kind: "settlement_fee", direction: "debit", amount, recognizedAt, eventKey: `${source}:${id}:fee`,
  } });
}

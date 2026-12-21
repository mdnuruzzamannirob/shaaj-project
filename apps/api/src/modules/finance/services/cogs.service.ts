import type { Prisma } from "../../../generated/prisma/client.ts";
import { appendFinancialEvent } from "../repositories/financial-event.repository.ts";

export async function postDeliveredCosts(tx: Prisma.TransactionClient, deliveredAt: Date,
  issues: { id: string; quantity: number; unitCost: bigint }[]) {
  for (const issue of issues) {
    const amount = issue.unitCost * BigInt(issue.quantity);
    if (amount > 0n) await appendFinancialEvent(tx, { data: {
      kind: "cogs", direction: "debit", amount, recognizedAt: deliveredAt, eventKey: `cost-issue:${issue.id}:cogs`,
    } });
  }
}

export async function postDeliveredRevenue(tx: Prisma.TransactionClient, recognizedAt: Date, eventKey: string, amount: bigint) {
  if (amount > 0n) await appendFinancialEvent(tx, { data: {
    kind: "revenue", direction: "credit", amount, recognizedAt, eventKey,
  } });
}

export function deliveredMerchandiseAmount(line: { unitPrice: bigint; discount: bigint; quantity: number },
  priorDelivered: number, delivered: number) {
  const units = BigInt(line.quantity);
  const net = line.unitPrice * units - line.discount;
  return net * BigInt(priorDelivered + delivered) / units - net * BigInt(priorDelivered) / units;
}

import type { Prisma } from "../../../generated/prisma/client.ts";
import { appendFinancialEvent, findFinancialEvent, financialTotal } from "../repositories/financial-event.repository.ts";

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

export async function postRecoveredCosts(tx: Prisma.TransactionClient, input: {
  issueId: string; returnId: string; quantity: number; unitCost: bigint; recognizedAt: Date;
}) {
  const original = await findFinancialEvent(tx, `cost-issue:${input.issueId}:cogs`);
  if (!original) return;
  const source = `cost-issue:${input.issueId}:recovery:`;
  const reversed = await financialTotal(tx, { kind: "cogs_reversal", eventKey: { startsWith: source } });
  const recovered = input.unitCost * BigInt(input.quantity);
  const remaining = original.amount - reversed;
  const amount = recovered < remaining ? recovered : remaining;
  if (amount > 0n) await appendFinancialEvent(tx, { data: {
    kind: "cogs_reversal", direction: "credit", amount, recognizedAt: input.recognizedAt,
    eventKey: source + input.returnId,
  } });
}

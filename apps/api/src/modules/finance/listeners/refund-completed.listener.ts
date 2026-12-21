import type { Prisma } from "../../../generated/prisma/client.ts";
import { appendFinancialEvent, financialTotal, shipmentRevenueKeys } from "../repositories/financial-event.repository.ts";

async function postRefundCredit(tx: Prisma.TransactionClient, source: string, refundId: string,
  revenueKeys: string[], requested: bigint, recognizedAt: Date) {
  if (!requested || !revenueKeys.length) return;
  const earned = await financialTotal(tx, { kind: "revenue", eventKey: { in: revenueKeys } });
  const credited = await financialTotal(tx, { kind: "refund_credit", eventKey: { startsWith: source } });
  const available = earned - credited;
  const amount = requested < available ? requested : available;
  if (amount > 0n) await appendFinancialEvent(tx, { data: {
    eventKey: source + refundId, kind: "refund_credit", direction: "debit", amount, recognizedAt,
  } });
}

export async function postVerifiedRefundCredits(tx: Prisma.TransactionClient, input: {
  refundId: string; orderId: string; lineId: string; merchandiseCredit: bigint; shippingCredit: bigint; completedAt: Date;
}) {
  const keys = input.merchandiseCredit ? await shipmentRevenueKeys(tx, input.lineId) : [];
  await postRefundCredit(tx, `order-line:${input.lineId}:refund:`, input.refundId, keys, input.merchandiseCredit, input.completedAt);
  await postRefundCredit(tx, `order:${input.orderId}:shipping:refund:`, input.refundId,
    [`order:${input.orderId}:shipping:revenue`], input.shippingCredit, input.completedAt);
}

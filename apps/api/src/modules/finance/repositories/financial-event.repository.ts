import type { Prisma } from "../../../generated/prisma/client.ts";

export function appendFinancialEvent(
  tx: Prisma.TransactionClient,
  args: Prisma.FinancialEventCreateArgs,
) {
  return tx.financialEvent.create(args);
}

export function findFinancialEvent(tx: Prisma.TransactionClient, eventKey: string) {
  return tx.financialEvent.findUnique({ where: { eventKey } });
}

export async function financialTotal(tx: Prisma.TransactionClient, where: Prisma.FinancialEventWhereInput) {
  const result = await tx.financialEvent.aggregate({ where, _sum: { amount: true } });
  return result._sum.amount ?? 0n;
}

export async function shipmentRevenueKeys(tx: Prisma.TransactionClient, lineId: string) {
  const parcels = await tx.shipmentLine.findMany({ where: { orderLineId: lineId }, select: { shipmentId: true } });
  return parcels.map(({ shipmentId }) => `shipment:${shipmentId}:line:${lineId}:revenue`);
}
